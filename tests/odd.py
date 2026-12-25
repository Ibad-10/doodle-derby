"""Bodies nobody trained: writes tests/odd.json for tests/odd.mjs. Needs mujoco, numpy and cma. Run: python tests/odd.py"""
import json, pathlib, sys
sys.dont_write_bytecode = True
root = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / "server"))
import sim

BODIES = {
    "one leg": {"legs": 1}, "two legs": {"legs": 2, "leg_length": 0.9}, "three legs": {"legs": 3}, "six legs": {"legs": 6},
    "tiny": {"legs": 4, "leg_length": 0.25, "leg_thickness": 0.03, "foot_size": 0.04, "body_length": 0.4, "body_height": 0.2, "neck": 0, "head": 0.07, "tail": 0},
    "huge": {"legs": 4, "leg_length": 1.1, "leg_thickness": 0.09, "foot_size": 0.13, "body_length": 1.4, "body_height": 0.6, "neck": 0.8, "head": 0.24, "tail": 0.8},
    "tiny worm": {"legs": 0, "body_length": 0.4, "body_height": 0.2}, "huge worm": {"legs": 0, "body_length": 1.4, "body_height": 0.6},
}
out = []
for name, raw in BODIES.items():
    plan = sim.clean_plan({"name": name, **raw})
    xml, meta = sim.build(plan, [("sand", 14), ("ice", 12)], obstacles=True)
    out.append({"id": name, "name": name, "plan": plan, "race": {"xml": xml, "meta": meta}})
(root / "odd.json").write_text(json.dumps(out), newline="\n")
print(len(out), "bodies")
