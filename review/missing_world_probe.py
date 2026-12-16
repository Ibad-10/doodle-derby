"""plan_round promises every surface at least one try. Does it hold when the model covers only one of three?
Run from this folder: ../.venv/Scripts/python missing_world_probe.py
No network: coach.ask is replaced with a canned model reply."""
import pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "server"))
import coach  # noqa: E402
from sim import clean_plan  # noqa: E402

coach.ask = lambda *a, **k: {"say": "All in on snow.", "tries": [
    {"world": "snow", "style": "trot", "stance": 0.1, "crouch": 0.1 * i % 0.6, "max_freq": 3.0} for i in range(8)]}
plan = clean_plan({"legs": 4})
step = coach.plan_round(plan, ["snow", "sand", "ice"], [])
print("worlds in round 1:", [t["world"] for t in step["tries"]])
print("surfaces with no try:", sorted({"snow", "sand", "ice"} - {t["world"] for t in step["tries"]}))
