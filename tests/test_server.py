import base64, io, json, pathlib, sys

import pytest
from PIL import Image, ImageDraw

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "server"))
import coach, sim


def png(draw=True):
    im = Image.new("RGB", (300, 300), "white")
    if draw:
        ImageDraw.Draw(im).line([(20, 20), (250, 200)], fill="#c0392b", width=14)
    b = io.BytesIO(); im.save(b, "PNG")
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()


@pytest.mark.parametrize("raw", [None, [], {}, {"legs": "many", "leg_length": float("nan")}, {"legs": 99, "body_length": -5, "name": "x" * 500}])
def test_any_model_output_becomes_a_body_that_simulates(raw):
    p = sim.clean_plan(raw)
    r = sim.Sim(p, [("ice", 10)]).rollout(sim.gait([0] * 6, sim.clean_recipe(raw, p), sim.build(p, [("ice", 10)])[1]), 0.3)
    assert 0 <= p["legs"] <= 8 and abs(r["distance"]) < 5


@pytest.mark.parametrize("legs", range(9))
def test_every_leg_count_learns_to_move(legs):
    p = sim.clean_plan({"legs": legs})
    r = sim.train(p, "sand", sim.clean_recipe({}, p), gens=6, pop=8, seconds=2.0)
    assert r["distance"] > 0.3, (legs, r["distance"])


class Fake:
    def __init__(self, log, *a): self.a, self.id = a, "fc-test"; log.append(a)
    def poll(self):
        plan, world, recipe, start = self.a
        d = {"hop": 5.0, "trot": 3.0}.get(recipe["style"], 1.0)
        return {"recipe": recipe, "world": world, "gait": {}, "params": [0] * 6, "curve": [d], "distance": d, "fall_rate": 0.1,
                "fell_mostly": None, "still_falls": recipe["style"] == "bound", "wobble": 0, "slip": 0, "frames": [], "flop": []}


def go(plan, worlds, planner):
    log, ev = [], []
    g = coach.run(sim.clean_plan(plan), worlds, lambda *a: Fake(log, *a), lambda k, t, **x: ev.append((k, t)), planner)
    return g, log, ev


def test_coach_survives_a_dead_model_and_keeps_the_best_gait():
    def dead(*a): raise TimeoutError
    g, log, ev = go({"legs": 4}, ["sand", "ice"], dead)
    assert [x["world"] for x in g] == ["sand", "ice"] and all(x["label"] == "trot" for x in g)
    assert [k for k, _ in ev][:3] == ["error", "decision", "modal_job"] and ev[-1][0] == "gears"


def test_rule_book_changes_with_the_body():
    styles = {n: {t["recipe"]["style"] for t in coach.plan_by_rules(sim.clean_plan({"legs": n}), ["ice"], [])["tries"]} for n in (0, 2, 4)}
    assert len({frozenset(s) for s in styles.values()}) == 3


def test_model_plans_are_checked(monkeypatch):
    monkeypatch.setattr(coach, "ask", lambda *a, **k: {"say": "go", "tries": [{"world": "lava", "style": "fly"}, {"world": "sand", "style": "slither"}, {"world": "sand", "style": "hop", "crouch": 99}]})
    s = coach.plan_round(sim.clean_plan({"legs": 4}), ["sand", "ice"], [])
    assert {t["world"] for t in s["tries"]} == {"sand", "ice"} and all(t["recipe"]["crouch"] <= 0.6 for t in s["tries"])


def test_drawings_are_checked():
    _, im = coach.read_png(png())
    assert coach.ink_colors(im)[0].startswith("#")
    assert coach.ink_colors(coach.read_png(png(False))[1]) == []
    for bad in ("", "hello", "data:image/png;base64,AAAA", "data:image/png;base64," + "A" * 2_000_000):
        with pytest.raises(ValueError):
            coach.read_png(bad)


def test_physics_glitches_cannot_win():
    # This body and recipe once "walked" 80 m in 4 s because the solver blew up.
    p = sim.clean_plan({"legs": 2, "leg_length": 0.3, "body_height": 0.6})
    for style in ("hop", "trot"):
        for stance in (0, 0.2):
            r = sim.train(p, "sand", sim.clean_recipe({"style": style, "crouch": 0.6, "max_freq": 3.5, "stance": stance}, p))
            assert r["distance"] < 9 * 4 and all(abs(b[0] - a[0]) < 0.3 for a, b in zip(r["frames"], r["frames"][1:])), r["distance"]
