"""Modal app. Deploy: modal deploy server/app.py

gait_try   one training try, one container. The coach launches several at once.
coach_run  the agent for one drawing. Writes its log to a Dict as it goes.
web        the public API. Everything scales to zero when nobody is playing.
"""
import hashlib, json, os, pathlib, random, time, uuid

import modal

HERE = pathlib.Path(__file__).parent
FIXTURES = HERE.parent / "web/public/fixtures"
KEYS = ("MISTRAL_API_KEY", "ELEVENLABS_API_KEY", "MISTRAL_MODEL")


def local_secrets():
    """Only the keys the app needs, read from .env on the machine that deploys."""
    if not modal.is_local():
        return {}
    rows = [r.split("=", 1) for r in (HERE.parent / ".env").read_text().splitlines() if "=" in r and not r.startswith("#")]
    return {k.strip(): v.strip() for k, v in rows if k.strip() in KEYS and v.strip()}


app = modal.App("doodle-derby")
base = modal.Image.debian_slim(python_version="3.12").pip_install("mujoco==4.1.0", "cma", "numpy")
train_image = base.add_local_python_source("sim")
web_image = base.pip_install("fastapi[standard]", "httpx", "pillow").add_local_python_source("sim", "coach")
if modal.is_local():
    for f in ("riddles.json", "rivals-lake.json", "rivals-ridge.json"):
        web_image = web_image.add_local_file(FIXTURES / f, f"/data/{f}")
# Imported in global scope so memory snapshots capture them. That keeps the first visit fast after a quiet hour.
with train_image.imports():
    import sim
with web_image.imports():
    import coach
    import httpx
    from fastapi import Body, FastAPI, HTTPException, Response
    from fastapi.middleware.cors import CORSMiddleware

secrets = [modal.Secret.from_dict(local_secrets())]
store = modal.Dict.from_name("doodle-derby", create_if_missing=True)  # entries expire after 7 idle days

DAILY = {"creature": 250, "speak": 800, "debrief": 400, "sound": 250}  # hard stop on credit use


@app.function(image=train_image, cpu=4.0, memory=1024, timeout=90, max_containers=40, scaledown_window=120, retries=0, enable_memory_snapshot=True)
def gait_try(plan, world, recipe, start=None):
    return sim.train(plan, world, recipe, start=start, cores=4)


@app.function(image=web_image, cpu=0.25, timeout=150, max_containers=15, scaledown_window=60, secrets=secrets, enable_memory_snapshot=True)
def coach_run(cid, png, colors, riddle, legs=None):
    build, clean_plan = sim.build, sim.clean_plan
    t0, count = time.time(), 0

    def emit(kind, text, **k):
        nonlocal count
        store[f"{cid}:{count}"] = {"i": count, "t": round(time.time() - t0, 1), "type": kind, "text": text, **k}
        count += 1
        store[f"{cid}:n"] = count

    class Job:
        def __init__(self, *a):
            self.call = gait_try.spawn(*a)
            self.id = self.call.object_id

        def poll(self):
            try:
                return self.call.get(timeout=0)
            except (TimeoutError, modal.exception.TimeoutError):
                return None

    creature = None
    try:
        try:
            seen = coach.read_doodle(png)
        except Exception as e:
            emit("error", f"The drawing reader did not answer ({type(e).__name__}). Guessing a four-legged body.")
            seen = {"guesses": [{"name": "mystery beast", "confidence": 0.0}], "notes": "", "roast": "", "plan": clean_plan({})}
        if legs is not None:  # the player corrected the leg count
            seen["plan"] = clean_plan({**seen["plan"], "legs": legs})
            seen["notes"] = f"{legs} legs, says the artist"
        plan, top = seen["plan"], seen["guesses"][0]["name"]
        emit("guess", f"Is it... {top}?", data={"guesses": seen["guesses"], "legs": plan["legs"], "notes": seen["notes"]})
        if seen["roast"]:
            emit("roast", seen["roast"])
        worlds = list(dict.fromkeys(w for w, _ in riddle["track"]))
        gears = coach.run(plan, worlds, Job, emit)
        if not gears:
            raise RuntimeError("no gait finished")
        xml, meta = build(plan, riddle["track"], obstacles=True)
        creature = {"id": cid, "name": plan["name"].title(), "guess": top, "cpu": False, "doodle": png, "colors": colors or ["#b9803f"],
                    "plan": plan, "race": {"xml": xml, "meta": meta}, "gears": gears, "skin_url": None}
        store[f"{cid}:creature"] = creature
    except Exception as e:
        print("coach_run failed", cid, repr(e))
        emit("error", "Training stopped early. Please try that drawing again.")
    store[f"{cid}:done"] = True


@app.function(image=web_image, cpu=0.25, max_containers=3, scaledown_window=300, secrets=secrets, enable_memory_snapshot=True)
@modal.concurrent(max_inputs=60)
@modal.asgi_app()
def web():
    api = FastAPI(title="Doodle Derby", docs_url=None, redoc_url=None)
    api.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["content-type"])
    dice = random.SystemRandom()  # a plain seed would be frozen into the snapshot
    riddles = {r["id"]: r for r in json.loads(pathlib.Path("/data/riddles.json").read_text())}
    rivals = {i: json.loads(pathlib.Path(f"/data/rivals-{i}.json").read_text()) for i in riddles}

    def spend(kind):
        # ponytail: read-then-write can undercount under heavy load; use a real counter if this goes public for long
        k = f"count:{kind}:{time.strftime('%Y%m%d')}"
        n = store.get(k, 0)
        if n >= DAILY[kind]:
            raise HTTPException(429, "The workshop is full for today. Race with the saved creatures instead.")
        store[k] = n + 1

    def known(cid):
        if not (isinstance(cid, str) and len(cid) == 32 and cid.isalnum() and store.get(f"{cid}:n") is not None):
            raise HTTPException(404, "no such creature")
        return cid

    @api.get("/health")
    def health():
        return {"ok": True}

    @api.get("/riddle")
    def riddle():
        return dice.choice(list(riddles.values()))

    @api.post("/creatures")
    def create(riddle_id: str = Body(), doodle: str = Body(), legs: int | None = Body(default=None, ge=0, le=8)):
        if riddle_id not in riddles:
            raise HTTPException(400, "unknown riddle")
        try:
            png, im = coach.read_png(doodle)
        except ValueError as e:
            raise HTTPException(400, str(e))
        colors = coach.ink_colors(im)
        if not colors:
            raise HTTPException(400, "The paper is empty. Draw something first.")
        spend("creature")
        cid = uuid.uuid4().hex
        store[f"{cid}:n"] = 0
        coach_run.spawn(cid, png, colors, riddles[riddle_id], legs)
        return {"id": cid}

    @api.get("/creatures/{cid}")
    def poll(cid: str, after: int = 0):
        known(cid)
        done = bool(store.get(f"{cid}:done"))  # read before the events, so none are missed
        n = store[f"{cid}:n"]
        return {"events": [store[f"{cid}:{i}"] for i in range(max(0, after), n)], "done": done,
                "creature": store.get(f"{cid}:creature") if done else None}

    @api.get("/rivals")
    def get_rivals(riddle_id: str):
        if riddle_id not in rivals:
            raise HTTPException(400, "unknown riddle")
        return dice.sample(rivals[riddle_id], 3)

    @api.post("/debrief")
    def debrief(id: str = Body(), place: int = Body(), time_: float = Body(alias="time"), falls: int = Body(), splits: list = Body(default=[])):
        cid = known(id)
        creature = store.get(f"{cid}:creature")
        if not creature:
            raise HTTPException(409, "still training")
        spend("debrief")
        clean = [{"world": str(s.get("world"))[:8], "seconds": round(float(s.get("seconds") or 0), 1), "gear": str(s.get("gear"))[:12]}
                 for s in splits[:5] if isinstance(s, dict)]
        notes = [store[f"{cid}:{i}"]["text"] for i in range(store[f"{cid}:n"])]
        try:
            return coach.debrief(creature, max(1, min(4, place)), round(time_, 1), max(0, falls), clean, notes)
        except Exception as e:
            print("debrief failed", repr(e))
            raise HTTPException(503, "The coach has gone for a mince pie.")

    def sound_of(name):
        """A short comic noise for an animal or object. Kept, so each name is paid for once."""
        name = "".join(c for c in name.lower() if c.isalpha() or c == " ")[:24].strip() or "mystery beast"
        key = f"sound:{name}"
        audio = store.get(key)
        if audio is None:
            spend("sound")
            r = httpx.post("https://api.elevenlabs.io/v1/sound-generation", timeout=25, params={"output_format": "mp3_44100_64"},
                           headers={"xi-api-key": os.environ.get("ELEVENLABS_API_KEY", "")},
                           json={"text": f"one short funny cartoon noise made by a {name}, clean, close up, no music, no speech",
                                 "duration_seconds": 1.4, "prompt_influence": 0.5})
            if r.status_code != 200:
                print("sound failed", r.status_code)
                raise HTTPException(502, "no sound today")
            audio = r.content
            store[key] = audio
        return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=86400"})

    @api.post("/sound")
    def creature_sound(id: str = Body(embed=True)):
        creature = store.get(f"{known(id)}:creature")
        guess = creature["guess"] if creature else next((e["data"]["guesses"][0]["name"] for i in range(store[f"{id}:n"])
                                                         if (e := store[f"{id}:{i}"])["type"] == "guess"), None)
        if not guess:
            raise HTTPException(409, "not guessed yet")
        return sound_of(guess)

    @api.get("/sound/{name}")
    def rival_sound(name: str):
        if name not in ("camel", "penguin", "spider", "snake"):
            raise HTTPException(404, "unknown rival")
        return sound_of(name)

    @api.get("/leaderboard")
    def leaderboard(riddle_id: str):
        if riddle_id not in riddles:
            raise HTTPException(400, "unknown riddle")
        return coach.ranked(store.get(f"board:{riddle_id}", []))[:10]

    @api.post("/scores")
    def score(id: str = Body(), time_: float = Body(alias="time"), falls: int = Body(default=0, ge=0, le=999)):
        creature = store.get(f"{known(id)}:creature")
        if not creature:
            raise HTTPException(409, "still training")
        track = creature["race"]["meta"]["track"]
        rid = next(r["id"] for r in riddles.values() if [w for w, _ in r["track"]] == [w for w, _ in track])
        # The race runs in the browser, so times are claims. This only stops impossible ones.
        if not sum(n for _, n in track) / 5 < time_ < 600:
            raise HTTPException(400, "that time is not possible")
        # ponytail: read-then-write can lose a score if two arrive together; fine for a friendly board
        board, row = coach.add_score(store.get(f"board:{rid}", []), creature, round(time_, 2), falls)
        store[f"board:{rid}"] = board
        return row

    @api.post("/speak")
    def speak(text: str = Body(embed=True)):
        text = coach.line(text, 200)
        if not text:
            raise HTTPException(400, "nothing to say")
        key = "voice:" + hashlib.sha256(text.encode()).hexdigest()
        audio = store.get(key)
        if audio is None:
            spend("speak")
            r = httpx.post("https://api.elevenlabs.io/v1/text-to-speech/N2lVS1w4EtoT3dr4eOWO", timeout=20, params={"output_format": "mp3_44100_64"},
                           headers={"xi-api-key": os.environ.get("ELEVENLABS_API_KEY", "")},
                           json={"text": text, "model_id": "eleven_flash_v2_5", "voice_settings": {"stability": 0.35, "similarity_boost": 0.7, "style": 0.4}})
            if r.status_code != 200:
                print("voice failed", r.status_code)
                raise HTTPException(502, "voice is resting")
            audio = r.content
            store[key] = audio
        return Response(audio, media_type="audio/mpeg")

    return api
