"""Is there one best body? Trains ten shapes on Modal with the rule-book coach, saves them for tests/balance.mjs to race."""
import json, pathlib, sys
import modal
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import coach
from proof import BODIES, Job
from sim import build, clean_plan
BODIES = {**BODIES, "car": {"legs": 4, "leg_length": 0.25, "body_length": 1.0, "body_height": 0.4, "neck": 0, "tail": 0}}
TRACKS = {r["id"]: r["track"] for r in json.loads((HERE.parent / "web/public/fixtures/riddles.json").read_text(encoding="utf8"))}
from concurrent.futures import ThreadPoolExecutor
def make(a):
    (track_id, track), (name, raw) = a
    plan = clean_plan({**raw, "name": name})
    gears = coach.run(plan, list(dict.fromkeys(w for w, _ in track)), Job, lambda *x, **k: None, coach.plan_by_rules)
    xml, meta = build(plan, track, obstacles=True)
    return {"track": track_id, "name": name, "race": {"xml": xml, "meta": meta}, "gears": gears}
if __name__ == "__main__":
    with ThreadPoolExecutor(6) as p:
        out = list(p.map(make, [(t, b) for t in TRACKS.items() for b in BODIES.items()]))
    pathlib.Path(sys.argv[1]).write_text(json.dumps(out)); print(len(out), "creatures")
