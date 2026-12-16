"""Train a few creatures from real Quick, Draw! doodles on Modal: UI fixtures and CPU rivals. Deploy server/app.py first.

Doodles: Quick, Draw! dataset, Google Creative Lab / Google Inc., CC BY 4.0.
"""
import base64, io, json, pathlib, random, urllib.request

import modal
from PIL import Image, ImageDraw

from sim import build, clean_plan, clean_recipe, styles_for

OUT = pathlib.Path(__file__).parent.parent / "web/public/fixtures"
TRACKS = {"lake": [["sand", 14], ["ice", 12]], "ridge": [["snow", 12], ["sand", 10], ["ice", 10]],
          "peak": [["snow", 14], ["ice", 12]], "village": [["ice", 10], ["sand", 10], ["snow", 10]]}
# Easy on purpose: anyone should know within five seconds what the track is and have an idea what to draw.
RIDDLES = {
    "lake": ["First a beach, then a frozen pond. Who can run on sand and not slip on ice?",
             "Santa dropped a mince pie on the far side of a beach and an icy lake. Draw someone to fetch it!",
             "I start as a desert and end as a skating rink. What would dare to cross me?"],
    "ridge": ["Snow, then sand, then ice. Even the weather is confused. Who could walk through all three?",
              "The sleigh is stuck past a snowy hill, a sandy path and an icy lake. Send someone silly to save it!",
              "A snowman's garden, a camel's kitchen, then a penguin's dance floor. Who fits in everywhere?"],
    "peak": ["Deep snow, then slippery ice. The penguins say it is easy. Who else could do it?",
             "The North Pole post is late! It must cross the snow and the frozen lake. Draw a postman. Legs are optional.",
             "Snow on its toes, then ice under its tummy. Who would enjoy that?"],
    "village": ["Slide on the ice, stomp on the sand, hop through the snow. Who can do all three?",
                "The gingerbread man ran off over ice, sand and snow. Draw someone to catch him!",
                "It starts as a skating rink, turns into a beach and ends in a snowball fight. Who is coming?"]}
HINTS = {"lake": "Sand, then ice. Long legs love sand. Short legs and bellies do well on ice.",
         "ridge": "Snow, sand, then ice. A bit of everything, so four legs are a safe start.",
         "peak": "Snow, then ice. Keep it low and steady, or bring lots of legs.",
         "village": "Ice, sand, then snow. Start slippery, finish strong. Legs or no legs, both can win."}
CAST = {  # plans written by hand from looking at the category; the live game reads drawings with a vision model
    "camel": (dict(legs=4, leg_length=0.75, neck=0.5, tail=0.2), ["#c98a3c", "#8a5a24"]),
    "penguin": (dict(legs=2, leg_length=0.3, body_length=0.4, body_height=0.5, foot_size=0.11, neck=0, tail=0.1), ["#2f3b4c", "#f2a43a"]),
    "spider": (dict(legs=8, leg_length=0.6, body_length=0.5, leg_thickness=0.035, neck=0, tail=0), ["#5b4a6b", "#b33a3a"]),
    "snake": (dict(legs=0, body_length=1.2), ["#4f8a4b", "#d8c04a"]),
}


def doodle(word, seed=3):
    url = f"https://storage.googleapis.com/quickdraw_dataset/full/simplified/{word}.ndjson"
    req = urllib.request.Request(url, headers={"Range": "bytes=0-600000"})
    rows = [json.loads(x) for x in urllib.request.urlopen(req, timeout=60).read().split(b"\n")[:-1]]
    d = random.Random(seed).choice([r for r in rows if r["recognized"] and len(r["drawing"]) >= 3])
    im = Image.new("RGB", (512, 512), "white")
    pen = ImageDraw.Draw(im)
    for xs, ys in d["drawing"]:
        pen.line([(40 + x * 1.69, 40 + y * 1.69) for x, y in zip(xs, ys)], fill="black", width=9, joint="curve")
    b = io.BytesIO()
    im.save(b, "PNG")
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode(), d["key_id"]


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    plans = {n: clean_plan({**p, "name": n}) for n, (p, _) in CAST.items()}
    gait_try = modal.Function.from_name("doodle-derby", "gait_try")
    calls = [(n, w, s, gait_try.spawn(p, w, clean_recipe({"style": s}, p), None)) for n, p in plans.items() for w in ("sand", "ice", "snow") for s in styles_for(p)]
    done = [(n, w, s, c.get()) for n, w, s, c in calls]
    creatures, parity = {}, []
    for n, plan in plans.items():
        best = {w: max((r for a, b, _, r in done if a == n and b == w), key=lambda r: r["distance"]) for w in ("sand", "ice", "snow")}
        gears = [{"label": r["recipe"]["style"], "world": w, "distance": r["distance"], "gait": r["gait"]} for w, r in best.items()]
        png, key = doodle(n)
        for t, track in TRACKS.items():
            xml, meta = build(plan, track, obstacles=True)
            worlds = {w for w, _ in track}
            creatures.setdefault(t, []).append({"id": f"cpu-{n}-{t}", "name": n.title(), "guess": n, "cpu": True, "doodle": png, "quickdraw_key": key,
                "colors": CAST[n][1], "plan": plan, "race": {"xml": xml, "meta": meta}, "gears": [g for g in gears if g["world"] in worlds], "skin_url": f"/fixtures/skins/{n}.glb"})
        for g in gears[:2]:
            xml, meta = build(plan, [(g["world"], 40.0)])
            parity.append({"name": f"{n}-{g['world']}-{g['label']}", "expect": g["distance"], "race": {"xml": xml, "meta": meta}, "gears": [g]})
    for t, cs in creatures.items():
        (OUT / f"rivals-{t}.json").write_text(json.dumps(cs, separators=(",", ":")))
    (OUT.parent.parent.parent / "tests/parity.json").write_text(json.dumps(parity, separators=(",", ":")))
    (OUT / "riddles.json").write_text(json.dumps([{"id": t, "text": RIDDLES[t][0], "texts": RIDDLES[t], "hint": HINTS[t], "track": track}
                                                  for t, track in TRACKS.items()], indent=1))
    # A workshop replay for the UI. Real training results; the coach's lines are samples.
    ev, t = [], 0.0
    def add(kind, text, dt=0.4, **k):
        global t
        t += dt
        ev.append({"i": len(ev), "t": round(t, 1), "type": kind, "text": text, **k})
    add("guess", "Is it... a camel?", data={"guesses": [{"name": "camel", "confidence": 0.72}, {"name": "dinosaur", "confidence": 0.16}, {"name": "sofa", "confidence": 0.05}], "legs": 4, "notes": "four long legs, one brave hump"})
    add("roast", "A camel, apparently. The hump is doing most of the acting.", 1.2)
    for rnd, world, why in ((1, "sand", "Four long legs on loose sand. Diagonal steps should keep it level, but I want a hop and a bound to compare against."),
                            (2, "ice", "Now the ice. Feet will slide, so I expect smaller pushes to win. Testing the sand winner against the others.")):
        add("decision", why, 1.0, data={"round": rnd})
        runs = [(s, r) for a, b, s, r in done if a == "camel" and b == world]
        for s, _ in runs:
            add("modal_job", f"Train {s} on {world}", 0.1, job={"key": f"{world}-{s}", "style": s, "world": world, "call_id": f"fc-SAMPLE{rnd}{s}"})
        top = max(r["distance"] for _, r in runs)
        for s, r in runs:
            data = {k: r[k] for k in ("distance", "fall_rate", "fell_mostly", "wobble", "slip", "curve", "frames", "flop")}
            add("result", f"{s}: {r['distance']} m, fell in {int(r['fall_rate'] * 100)}% of tries", 1.0, job={"key": f"{world}-{s}", "style": s, "world": world, "call_id": f"fc-SAMPLE{rnd}{s}"}, data={**data, "kept": r["distance"] == top})
    cam = creatures["lake"][0]
    add("gears", "Those are your gears. Shift when the ground changes.", 0.8, data={"gears": [{"label": g["label"], "world": g["world"]} for g in cam["gears"]]})
    (OUT / "workshop.json").write_text(json.dumps({"events": ev, "creature": {**cam, "id": "demo", "cpu": False}}, separators=(",", ":")))
    for n, w, s, r in done:
        print(n, w, s, r["distance"], "falls", r["fall_rate"], "slip", r["slip"])
