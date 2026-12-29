"""Modal app. Deploy: modal deploy server/app.py

gait_try   one training try, one container. The coach launches several at once.
coach_run  the agent for one drawing. Writes its log to a Dict as it goes.
web        the public API. Everything scales to zero when nobody is playing.
"""
import hashlib, hmac, json, os, pathlib, random, time, uuid

from typing import Literal

import modal

HERE = pathlib.Path(__file__).parent
FIXTURES = HERE.parent / "web/public/fixtures"
KEYS = ("MISTRAL_API_KEY", "ELEVENLABS_API_KEY", "MISTRAL_MODEL", "ROOM_KEY")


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
    web_image = web_image.add_local_file(HERE.parent / "web/src/lines.json", "/data/lines.json")
    for f in ["riddles.json", "workshop.json"] + [f.name for f in sorted(FIXTURES.glob("rivals-*.json"))]:
        web_image = web_image.add_local_file(FIXTURES / f, f"/data/{f}")
# Imported in global scope so memory snapshots capture them. That keeps the first visit fast after a quiet hour.
with train_image.imports():
    import sim
with web_image.imports():
    import coach
    import httpx
    from fastapi import Body, FastAPI, HTTPException, Request, Response
    from fastapi.middleware.cors import CORSMiddleware

secrets = [modal.Secret.from_dict(local_secrets())]
store = modal.Dict.from_name("doodle-derby", create_if_missing=True)  # entries expire after 7 idle days

DAILY = {"creature": 250, "speak": 800, "debrief": 400, "sound": 250, "skin": 250}  # hard stop on credit use
HOURLY = {"creature": 30, "speak": 250, "debrief": 40, "sound": 60, "wake": 24}  # per visitor; a whole venue can share one address


@app.function(image=train_image, cpu=4.0, memory=1024, timeout=90, max_containers=40, scaledown_window=30, retries=0, enable_memory_snapshot=True)
def gait_try(plan, world, recipe, start=None):
    if plan is None:  # only waking the machine up
        return None
    t = time.time()
    out = sim.train(plan, world, recipe, start=start, cores=4)
    # Shown in the notebook: which machine did the work, where, and for how long.
    out["ran"] = {"container": os.environ.get("MODAL_TASK_ID", "")[-8:], "region": os.environ.get("MODAL_REGION", ""), "seconds": round(time.time() - t, 1)}
    return out


def spend(kind):
    """Count one paid action. False when today's limit is used up."""
    return coach.claim(store, f"count:{kind}:{time.strftime('%Y%m%d')}", DAILY[kind])


def start_sculpture(cid, png, seen, colors):
    """Doodle to clay GLB on a GPU (skin/app.py). A bonus: any failure just means the drawing itself races."""
    if not spend("skin"):
        return None
    try:
        call = modal.Function.from_name("doodle-derby-skin", "make_skin").spawn(png, {**seen["plan"], "view": seen.get("view"), "parts": seen.get("parts", ""), "sure": seen["guesses"][0]["confidence"]}, seen["notes"], colors)
        store[f"{cid}:skin"] = {"state": "making"}
        return call
    except Exception as e:
        print("sculpture not started", repr(e))


@app.function(image=web_image, cpu=0.25, timeout=240, max_containers=15, scaledown_window=60, secrets=secrets, enable_memory_snapshot=True)
def coach_run(cid, png, colors, riddle, legs=None, cutout=None):
    build, clean_plan = sim.build, sim.clean_plan
    t0, count, said = time.time(), 0, []

    def emit(kind, text, **k):
        nonlocal count
        if kind in ("roast", "decision"):  # /speak may voice these; written first, so the browser never asks too early
            said.append(text)
            store[f"{cid}:said"] = said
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

        def cancel(self):
            try:
                self.call.cancel()
            except Exception as e:
                print("cancel failed", repr(e))

    creature = None
    try:
        try:
            seen = coach.read_doodle(cutout or png, legs)
        except Exception as e:
            emit("error", f"The drawing reader did not answer ({type(e).__name__}). Guessing a four-legged body.")
            seen = {"guesses": [{"name": "mystery beast", "confidence": 0.0}], "notes": "", "roasts": [], "plan": clean_plan({})}
        if legs is not None:  # the player corrected the leg count
            seen["plan"] = clean_plan({**seen["plan"], "legs": legs})
            seen["notes"] = f"{legs} legs, says the artist"
        plan, top = seen["plan"], seen["guesses"][0]["name"]
        emit("guess", f"Is it... {top}?", data={"guesses": seen["guesses"], "legs": plan["legs"], "notes": seen["notes"]})
        for r in seen["roasts"][:2]:
            emit("roast", r)
        clay = start_sculpture(cid, cutout or png, seen, colors)
        if clay:
            emit("modal_job", "Sculpt the doodle in clay on a GPU", job={"key": "sculpture", "style": "sculpt", "world": "clay", "call_id": clay.object_id})

        def look(wait=0):
            """Collect the sculpture if it is finished."""
            nonlocal clay
            if not clay:
                return
            try:
                out = clay.get(timeout=wait)
            except (TimeoutError, modal.exception.TimeoutError):
                return
            except Exception as e:
                out = {"ok": False, "reason": type(e).__name__}
            clay = None
            if out.get("ok") and out.get("glb") and len(out["glb"]) < 4_000_000:
                store[f"{cid}:glb"] = out["glb"]
                store[f"{cid}:skin"] = {"state": "ready"}
                pic = out.get("clay_png")
                emit("sculpture", "Your doodle, in clay.", data={"image": coach.small_jpeg(pic) if pic else None})
            else:
                store[f"{cid}:skin"] = {"state": "none"}
                emit("error", f"The clay did not hold ({out.get('reason') or 'no reason given'}). Racing the drawing itself.")

        worlds = list(dict.fromkeys(w for w, _ in riddle["track"]))
        gears = coach.run(plan, worlds, Job, emit, idle=look, started=t0)
        if not gears:
            raise RuntimeError("no gait finished")
        xml, meta = build(plan, riddle["track"], obstacles=True)
        creature = {"id": cid, "name": plan["name"].title(), "guess": top, "cpu": False, "doodle": png, "cutout": cutout or png, "colors": colors or ["#b9803f"],
                    "plan": plan, "race": {"xml": xml, "meta": meta}, "gears": gears, "roasts": seen["roasts"], "skin_url": f"/skins/{cid}.glb" if f"{cid}:skin" in store else None}
        store[f"{cid}:creature"] = creature
    except Exception as e:
        print("coach_run failed", cid, repr(e))
        emit("error", "Training stopped early. Please try that drawing again.")
    store[f"{cid}:done"] = True
    try:
        look(130)  # a cold sculptor needs about 85 s; the race can start without it; the game keeps asking for /skins/<id>.glb
    except Exception as e:
        print("sculpture late", repr(e))
    if store.get(f"{cid}:skin", {}).get("state") == "making":
        store[f"{cid}:skin"] = {"state": "none"}


@app.function(image=web_image, cpu=0.25, max_containers=3, scaledown_window=300, secrets=secrets, enable_memory_snapshot=True)
@modal.concurrent(max_inputs=60)
@modal.asgi_app()
def web():
    api = FastAPI(title="Doodle Derby", docs_url=None, redoc_url=None)
    api.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["content-type"])
    dice = random.SystemRandom()  # a plain seed would be frozen into the snapshot
    riddles = {r["id"]: r for r in json.loads(pathlib.Path("/data/riddles.json").read_text())}
    rivals = {i: json.loads(pathlib.Path(f"/data/rivals-{i}.json").read_text()) for i in riddles}

    lines = json.loads(pathlib.Path("/data/lines.json").read_text(encoding="utf-8"))
    api.state.lines = lines
    recorded = json.loads(pathlib.Path("/data/workshop.json").read_text(encoding="utf-8"))
    # Lines anyone may hear without a live creature: the recorded workshop and races with the practice animals.
    common = coach.script(lines, {recorded["creature"]["name"], *(c["name"] for r in rivals.values() for c in r)},
                          [*(recorded["creature"].get("roasts") or []), *(e["text"] for e in recorded["events"] if e["type"] in ("roast", "decision"))])

    def scripted(text, cid):
        """Did the game write this line, for this creature? Anything else is not voiced."""
        if text in common:
            return True
        if not (len(cid) == 32 and cid.isalnum()):
            return False
        creature = store.get(f"{cid}:creature")
        return text in coach.script(lines, [creature["name"]] if creature else [], [*store.get(f"{cid}:said", []), *(creature["roasts"] if creature else [])])

    def eleven(url, **k):
        """Post to ElevenLabs. It allows only a few requests at once, so wait a moment and try again when it is busy."""
        for wait in (0.6, 1.2, 2.0, 0):
            r = httpx.post(url, **k)
            if r.status_code != 429 or not wait:
                return r
            time.sleep(wait + random.random() * 0.4)

    def visitor(request):
        """This hour's name for a caller, without keeping the address."""
        return hashlib.sha256(f"{time.strftime('%Y%m%d%H')} {request.client.host if request.client else ''}".encode()).hexdigest()[:16]

    def pay(kind, request):
        if not coach.claim(store, f"who:{visitor(request)}:{kind}", HOURLY[kind]):
            raise HTTPException(429, "You have been busy. Give the workshop an hour to tidy up.")
        if not spend(kind):
            raise HTTPException(429, "The workshop is full for today. Race with the saved creatures instead.")

    def known(cid):
        if not (isinstance(cid, str) and len(cid) == 32 and cid.isalnum() and store.get(f"{cid}:n") is not None):
            raise HTTPException(404, "no such creature")
        return cid

    @api.get("/health")
    def health():
        return {"ok": True}

    @api.get("/riddle")
    def riddle():
        r = dice.choice(list(riddles.values()))
        return {**{k: r[k] for k in ("id", "hint", "track")}, "text": dice.choice(r["texts"])}

    @api.post("/warm")
    def warm(request: Request, kind: Literal["clay", "training"] = Body(), count: int = Body(default=1, ge=1, le=5)):
        """Wake machines while people draw, so nobody waits: a cold sculptor needs 25 to 85 s. Rooms send a key; anyone else gets one player's worth."""
        key = os.environ.get("ROOM_KEY", "")
        room = bool(key) and hmac.compare_digest(key.encode(), request.headers.get("x-room-key", "").encode())
        if not room and not coach.claim(store, f"who:{visitor(request)}:wake:{kind}", HOURLY["wake"] // 2 if kind == "training" else HOURLY["wake"]):
            return {"ok": False}
        if not coach.claim(store, f"count:wake:{kind}:{time.strftime('%Y%m%d%H')}", 240):
            return {"ok": False}
        try:
            if kind == "clay":
                modal.Function.from_name("doodle-derby-skin", "make_skin").spawn("", {})
            else:
                for _ in range(8 * (count if room else 1)):  # one machine per job of the coach's first round
                    gait_try.spawn(None, None, None)
        except Exception as e:
            print("not woken", kind, repr(e))
        return {"ok": True}

    @api.post("/creatures")
    def create(request: Request, riddle_id: str = Body(), doodle: str = Body(), legs: int | None = Body(default=None, ge=0, le=8)):
        if riddle_id not in riddles:
            raise HTTPException(400, "unknown riddle")
        try:
            png, im = coach.read_png(doodle)
        except ValueError as e:
            raise HTTPException(400, str(e))
        cut = coach.only_creature(im)
        colors = coach.ink_colors(cut)
        if not colors:
            raise HTTPException(400, "The paper is empty. Draw something first.")
        pay("creature", request)
        cid = uuid.uuid4().hex
        store[f"{cid}:n"] = 0
        coach_run.spawn(cid, png, colors, riddles[riddle_id], legs, coach.as_png(cut))
        return {"id": cid}

    @api.get("/creatures/{cid}")
    def poll(cid: str, after: int = 0):
        known(cid)
        done = bool(store.get(f"{cid}:done"))  # read before the events, so none are missed
        n = store[f"{cid}:n"]
        return {"events": [store[f"{cid}:{i}"] for i in range(max(0, after), n)], "done": done,
                "creature": store.get(f"{cid}:creature") if done else None}

    @api.get("/skins/{cid}.glb")
    def skin(cid: str):
        state = store.get(f"{known(cid)}:skin", {}).get("state", "none")
        if state == "ready":
            return Response(store[f"{cid}:glb"], media_type="model/gltf-binary", headers={"Cache-Control": "public, max-age=86400"})
        return Response(status_code=202 if state == "making" else 404)

    @api.get("/rivals")
    def get_rivals(riddle_id: str):
        if riddle_id not in rivals:
            raise HTTPException(400, "unknown riddle")
        return dice.sample(rivals[riddle_id], 3)

    @api.post("/debrief")
    def debrief(request: Request, id: str = Body(), place: int = Body(), time_: float = Body(alias="time"), falls: int = Body(), splits: list = Body(default=[])):
        cid = known(id)
        creature = store.get(f"{cid}:creature")
        if not creature:
            raise HTTPException(409, "still training")
        pay("debrief", request)
        def gear(n):  # the browser sends a position in the gear list
            return f"{creature['gears'][n]['label']} ({creature['gears'][n]['world']})" if type(n) is int and 0 <= n < len(creature["gears"]) else str(n)[:20]

        clean = [{"world": str(s.get("world"))[:8], "seconds": round(float(s.get("seconds") or 0), 1), "gear": gear(s.get("gear"))}
                 for s in splits[:5] if isinstance(s, dict)]
        notes = [store[f"{cid}:{i}"]["text"] for i in range(store[f"{cid}:n"])]
        try:
            return coach.debrief(creature, max(1, min(4, place)), round(time_, 1), max(0, falls), clean, notes)
        except Exception as e:
            print("debrief failed", repr(e))
            raise HTTPException(503, "The coach has gone for a mince pie.")

    def sound_of(name, request):
        """A short comic noise for an animal or object. Kept, so each name is paid for once."""
        name = "".join(c for c in name.lower() if c.isalpha() or c == " ")[:24].strip() or "mystery beast"
        key = f"sound:{name}"
        audio = store.get(key)
        if audio is None:
            pay("sound", request)
            r = eleven("https://api.elevenlabs.io/v1/sound-generation", timeout=25, params={"output_format": "mp3_44100_64"},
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
    def creature_sound(request: Request, id: str = Body(embed=True)):
        creature = store.get(f"{known(id)}:creature")
        guess = creature["guess"] if creature else next((e["data"]["guesses"][0]["name"] for i in range(store[f"{id}:n"])
                                                         if (e := store[f"{id}:{i}"])["type"] == "guess"), None)
        if not guess:
            raise HTTPException(409, "not guessed yet")
        return sound_of(guess, request)

    @api.get("/sound/{name}")
    def rival_sound(request: Request, name: str):
        if name not in ("camel", "penguin", "spider", "snake"):
            raise HTTPException(404, "unknown rival")
        return sound_of(name, request)

    today, TURNS = lambda: int(time.time() // 86400), ["lake", "peak", "garden", "ridge", "party", "village"]  # as in shared/worlds.ts

    @api.get("/leaderboard")
    def leaderboard(riddle_id: str = "", day: int | None = None):
        if day is not None:  # the race of the day: its top ten, and who won on each of the last seven days
            if not today() - 1 <= day <= today():
                raise HTTPException(400, "that race is over")
            boards = {d: store.get(f"board:day:{d}", []) for d in range(day - 6, day + 1)}
            return {"today": coach.ranked(boards[day])[:10], "week": [{"day": d, **coach.ranked(b)[0]} for d, b in boards.items() if b]}
        if riddle_id not in riddles:
            raise HTTPException(400, "unknown riddle")
        return coach.ranked(store.get(f"board:{riddle_id}", []))[:10]

    @api.post("/races")
    def race(id: str = Body(embed=True)):
        """Start the server's clock for a creature. A restart starts it again."""
        if not store.get(f"{known(id)}:creature"):
            raise HTTPException(409, "still training")
        store[f"{id}:race"] = time.time()
        return {"ok": True}

    @api.post("/scores")
    def score(id: str = Body(), time_: float = Body(alias="time"), falls: int = Body(default=0, ge=0, le=999), day: int | None = Body(default=None)):
        creature = store.get(f"{known(id)}:creature")
        if not creature:
            raise HTTPException(409, "still training")
        track = creature["race"]["meta"]["track"]
        rid = next(r["id"] for r in riddles.values() if [w for w, _ in r["track"]] == [w for w, _ in track])
        # A race that began just before midnight still counts for its day.
        if day is not None and (not today() - 1 <= day <= today() or TURNS[day % len(TURNS)] != rid):
            raise HTTPException(400, "that is not the race of the day")
        key = f"board:{rid}" if day is None else f"board:day:{day}"
        # The race runs in the browser, so times are claims. A claim needs a race that lasted at least that long on our clock,
        # counts once, and cannot beat the creature's trained speed or the length of the day's road. A patient cheat can still shave time off above that floor.
        try:
            began = store.pop(f"{id}:race")
        except KeyError:
            raise HTTPException(409, "start a race first")
        floor = max(coach.fastest(creature), 0 if day is None else coach.DAY_FLOOR)
        if not floor < time_ < min(600, time.time() - began + 5):  # 5 s: the start call can be slow to arrive
            raise HTTPException(400, "that time is not possible")
        # ponytail: read-then-write can lose a score if two arrive together; fine for a friendly board
        board, row = coach.add_score(store.get(key, []), creature, round(time_, 2), falls)
        store[key] = board
        return row

    @api.post("/speak")
    def speak(request: Request, text: str = Body(), mood: str = Body(default=""), id: str = Body(default="")):
        text = coach.line(text, 200)
        if not text:
            raise HTTPException(400, "nothing to say")
        if not scripted(text, id):
            raise HTTPException(403, "that line is not in the script")
        acted = coach.perform(text, mood)
        key = "voice4:" + hashlib.sha256(acted.encode()).hexdigest()
        audio = store.get(key)
        if audio is None:
            pay("speak", request)
            r = eleven("https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb", timeout=20, params={"output_format": "mp3_44100_64"},
                           headers={"xi-api-key": os.environ.get("ELEVENLABS_API_KEY", "")},
                           json={"text": acted, "model_id": "eleven_v4_turbo", "voice_settings": {"stability": 0.3}})
            if r.status_code != 200:
                print("voice failed", r.status_code)
                raise HTTPException(502, "voice is resting")
            audio = r.content
            store[key] = audio
        return Response(audio, media_type="audio/mpeg")

    return api
