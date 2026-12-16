"""Does the coach beat luck? Same bodies, same number of Modal jobs, same optimiser.

coach   reads results after round 1 and decides what to train next
random  spends the same number of jobs on random legal recipes, split evenly over the surfaces
Run: uvx --with httpx --with pillow --with numpy --with mujoco --with cma python server/proof.py   (needs MISTRAL_API_KEY)
"""
import json, os, pathlib, random, statistics, sys, time
from concurrent.futures import ThreadPoolExecutor

import modal

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
for row in (HERE.parent / ".env").read_text().splitlines():
    if row.startswith("MISTRAL_"):
        os.environ.setdefault(*row.strip().split("=", 1))
import coach
from sim import clean_plan, clean_recipe, styles_for

gait_try = modal.Function.from_name("doodle-derby", "gait_try")
WORLDS = ["sand", "ice"]
BODIES = {"snake": {"legs": 0}, "long eel": {"legs": 0, "body_length": 1.4, "body_height": 0.2},
          "penguin": {"legs": 2, "leg_length": 0.3, "body_height": 0.6}, "ostrich": {"legs": 2, "leg_length": 1.0, "neck": 0.8},
          "dog": {"legs": 4}, "giraffe": {"legs": 4, "leg_length": 1.1, "neck": 0.8}, "sausage dog": {"legs": 4, "leg_length": 0.25, "body_length": 1.4},
          "ant": {"legs": 6}, "spider": {"legs": 8, "leg_length": 0.8, "body_length": 0.5}, "crab": {"legs": 8, "leg_length": 0.35}}


class Job:
    def __init__(self, *a):
        self.call = gait_try.spawn(*a); self.id = self.call.object_id
    def poll(self):
        try: return self.call.get(timeout=0)
        except (TimeoutError, modal.exception.TimeoutError): return None


def total(results):
    return round(sum(r["distance"] for _, r in coach.best_gears(results, WORLDS)), 2)


def one(args):
    name, raw, seed = args
    plan, log, rng = clean_plan({**raw, "name": name}), [], random.Random(f"{name}{seed}")
    events = []
    gears = coach.run(plan, WORLDS, lambda *a: log.append(a) or Job(*a), lambda k, t, **x: events.append((k, t)))
    if any(k == "error" for k, _ in events):
        return None  # only compare clean runs of the real agent
    calls = []
    for i in range(len(log)):
        recipe = clean_recipe({"style": rng.choice(styles_for(plan)), "stance": rng.uniform(0, 0.5), "crouch": rng.uniform(0, 0.6),
                               "max_freq": rng.uniform(1, 3.5), "w_steady": rng.uniform(0, 3), "w_effort": rng.uniform(0, 1)}, plan)
        calls.append(gait_try.spawn(plan, WORLDS[i % 2], recipe, None))
    blind = total({i: c.get() for i, c in enumerate(calls)})
    return {"body": name, "seed": seed, "jobs": len(log), "coach": round(sum(g["distance"] for g in gears), 2), "random": blind}


if __name__ == "__main__":
    t = time.time()
    with ThreadPoolExecutor(4) as pool:
        rows = [r for r in pool.map(one, [(n, b, s) for s in (1, 2) for n, b in BODIES.items()]) if r]
    for r in rows:
        print(f"{r['body']:12} jobs {r['jobs']:2}  coach {r['coach']:6.2f}  random {r['random']:6.2f}  {'+' if r['coach'] > r['random'] else '-'}")
    gain = [r["coach"] / r["random"] - 1 for r in rows]
    out = {"rows": rows, "wins": sum(r["coach"] > r["random"] for r in rows), "runs": len(rows), "median_gain": round(statistics.median(gain), 3)}
    (HERE.parent / "proof.json").write_text(json.dumps(out, indent=1))
    print({k: v for k, v in out.items() if k != "rows"}, "%.0fs" % (time.time() - t))
