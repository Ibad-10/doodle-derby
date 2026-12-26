import base64, io, json, pathlib, sys, time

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
                "fell_mostly": None, "still_falls": recipe["style"] == "bound", "wobble": 0, "lean": 0, "slip": 0, "frames": [], "flop": []}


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


def test_snow_around_the_creature_is_cut_away():
    """A real drawing: snowflakes around a reindeer became body parts. Antlers, legs and marks on the body must stay."""
    from pathlib import Path
    im = coach.Image.open(Path(__file__).parent / "data" / "reindeer-in-snow.png").convert("RGB")
    cut = coach.only_creature(im)
    inked = lambda x, y: min(min(p) for p in cut.crop((x - 8, y - 8, x + 8, y + 8)).getdata()) < 200
    for flake in ((122, 117), (203, 110), (145, 71), (450, 101), (432, 173)):
        assert not inked(*flake), flake
    for part in ((350, 40), (398, 55), (30, 240), (100, 310), (170, 316), (245, 325), (285, 318), (128, 214), (230, 203), (320, 150)):
        assert inked(*part), part
    assert coach.only_creature(cut).tobytes() == cut.tobytes()


def test_players_never_read_setting_names():
    assert coach.line("Can more w_steady and max_freq help?") == "Can more steadiness and step speed help?"


def test_physics_glitches_cannot_win():
    # This body and recipe once "walked" 80 m in 4 s because the solver blew up.
    p = sim.clean_plan({"legs": 2, "leg_length": 0.3, "body_height": 0.6})
    for style in ("hop", "trot"):
        for stance in (0, 0.2):
            r = sim.train(p, "sand", sim.clean_recipe({"style": style, "crouch": 0.6, "max_freq": 3.5, "stance": stance}, p))
            assert r["distance"] < 9 * 4 and all(abs(b[0] - a[0]) < 0.3 for a, b in zip(r["frames"], r["frames"][1:])), r["distance"]


def test_coach_never_runs_the_same_experiment_twice(monkeypatch):
    t = {"world": "sand", "style": "trot", "crouch": 0.4, "max_freq": 3.5}
    monkeypatch.setattr(coach, "ask", lambda *a, **k: {"say": "go", "tries": [dict(t) for _ in range(8)]})
    tries = coach.plan_round(sim.clean_plan({"legs": 4}), ["sand"], [])["tries"]
    assert len(tries) == 8 and len({json.dumps(x["recipe"], sort_keys=True) for x in tries}) == 8
    assert all(0 <= x["recipe"]["crouch"] <= 0.6 and 1 <= x["recipe"]["max_freq"] <= 3.5 for x in tries)


def test_leaderboard_keeps_the_best_time_per_creature():
    c = lambda i: {"id": f"{i:032x}", "name": "Dog", "guess": "dog", "doodle": "x"}
    board, a = coach.add_score([], c(1), 20.0, 0)
    board, b = coach.add_score(board, c(2), 15.0, 1)
    board, worse = coach.add_score(board, c(1), 30.0, 0)
    assert (a["rank"], b["rank"], worse["rank"], worse["best"]) == (1, 1, 2, False)
    board, better = coach.add_score(board, c(1), 10.0, 0)
    assert better["best"] and [r["time"] for r in coach.ranked(board)] == [10.0, 15.0] and "id" not in coach.ranked(board)[0]


class FakeDict(dict):
    def put(self, k, v, *, skip_if_exists=False):
        if skip_if_exists and k in self:
            return False
        self[k] = v
        return True


def test_daily_limit_holds_when_two_requests_read_the_same_count():
    s = FakeDict()
    assert [coach.claim(s, "c", 2) for _ in range(3)] == [True, True, False]
    s = FakeDict()
    coach.claim(s, "c", 2)
    s["c"] = 0  # a second request read the counter before the first one wrote it
    assert coach.claim(s, "c", 2) and not coach.claim(s, "c", 2)


def test_out_of_time_cancels_the_jobs_and_skips_round_two():
    stopped, rounds = [], []

    class Slow:
        id = "fc-x"
        def poll(self): return None
        def cancel(self): stopped.append(1)

    def planner(plan, worlds, past):
        rounds.append(1)
        return {"say": "go", "tries": [{"world": "sand", "recipe": sim.clean_recipe({}, plan), "refine": None}]}

    log = []
    coach.run(sim.clean_plan({}), ["sand"], lambda *a: Slow(), lambda k, t, **x: log.append(k), planner=planner, started=time.time() - 74.5)
    assert stopped == [1] and rounds == [1] and "error" in log


def test_fastest_possible_time_follows_the_creature():
    c = {"race": {"meta": {"track": [["sand", 10], ["ice", 10]]}}, "gears": [{"world": "sand", "distance": 8.0}, {"world": "ice", "distance": 4.0}]}
    assert 8 < coach.fastest(c) < 15
    c["gears"] = [{"world": "sand", "distance": -1.0}]
    assert coach.fastest(c) > 0


def test_lines_are_performed_with_feeling():
    p = coach.perform("Is that a camel? I beg to disagree.", "roast")
    assert p.startswith("[") and "[laughs] I beg to disagree." in p
    assert coach.perform("Down it goes! Blame the artist.", "fall") != coach.perform("Down it goes! Blame the artist.", "win")
    assert coach.perform("Nice [whispers] try", "nonsense").count("[") == 1  # callers cannot add their own directions


def test_a_red_car_with_black_wheels_is_red():
    im = Image.new("RGB", (1024, 1024), "white")
    d = ImageDraw.Draw(im)
    d.line([(100, 600), (100, 480), (400, 300), (660, 300), (900, 500), (900, 600), (100, 600)], fill="#df3c39", width=22)
    for x in (280, 730):
        d.ellipse([x - 90, 550, x + 90, 730], outline="#263544", width=30)
    c = coach.ink_colors(im.resize((512, 512), Image.LANCZOS))
    assert c == ["#df3c39", "#263544"]


def test_every_job_carries_the_coachs_reason(monkeypatch):
    say = {"say": "Plan.", "tries": [{"world": "ice", "style": "trot", "why": "Short legs grip better"}, {"world": "ice", "style": "hop"}]}
    monkeypatch.setattr(coach, "ask", lambda *a, **k: say)
    log, jobs = [], []
    coach.run(sim.clean_plan({"legs": 4}), ["ice"], lambda *a: Fake(log, *a), lambda k, t, **x: jobs.append(x["job"]) if k == "modal_job" else None)
    assert jobs[0]["why"] == "Short legs grip better" and jobs[1]["why"] == ""
    assert jobs[0]["round"] == 1 and jobs[0]["recipe"]["max_freq"] and jobs[0]["from"] is None


def test_a_diving_gait_does_not_become_a_gear():
    r = {"world": "sand", "still_falls": False}
    runs = {"dive": {**r, "distance": 12.0, "lean": 54}, "walk": {**r, "distance": 9.0, "lean": 8}}
    assert coach.best_gears(runs, ["sand"])[0][0] == "walk"
    assert coach.best_gears({"dive": runs["dive"]}, ["sand"])[0][0] == "dive"


def test_every_surface_gets_a_try_when_the_model_forgets_two(monkeypatch):
    monkeypatch.setattr(coach, "ask", lambda *a, **k: {"say": "go", "tries": [{"world": "snow", "style": "trot", "crouch": i / 20} for i in range(8)]})
    tries = coach.plan_round(sim.clean_plan({"legs": 4}), ["snow", "sand", "ice"], [])["tries"]
    assert {t["world"] for t in tries} == {"snow", "sand", "ice"} and len(tries) == 8


def test_a_crash_while_launching_cancels_the_jobs_already_running():
    started, stopped = [], []

    class Job:
        id = "fc-x"
        def poll(self): return None
        def cancel(self): stopped.append(1)

    def launch(*a):
        if len(started) == 2:
            raise ConnectionError
        started.append(1)
        return Job()

    with pytest.raises(ConnectionError):
        coach.run(sim.clean_plan({}), ["sand", "ice"], launch, lambda *a, **k: None, planner=coach.plan_by_rules)
    assert len(stopped) == 2


def paper(name):
    from pathlib import Path
    im = Image.open(Path(__file__).parent / "data" / name).convert("RGBA")
    return Image.alpha_composite(Image.new("RGBA", im.size, "white"), im).convert("RGB")


@pytest.mark.parametrize("name, facts", [("two-legs-and-arms.png", (2, True)), ("dog.png", (4, False)), ("reindeer-in-snow.png", (4, False)), ("idea-spider.png", (0, True))])
def test_legs_are_measured_on_the_paper(name, facts):
    """A real drawing on two legs, with arms, was called an elephant and given four. 0: the ruler cannot tell, the model decides."""
    assert coach.measure(coach.only_creature(paper(name))) == facts


def test_the_ruler_and_the_artist_beat_the_model(monkeypatch):
    asked = []
    answer = {"guesses": [{"name": "elephant", "confidence": 0.8}], "legs": 4}
    monkeypatch.setattr(coach, "ask", lambda m, **k: asked.append(m[1]["content"][0]["text"]) or answer)
    blue = coach.as_png(paper("two-legs-and-arms.png"))
    seen = coach.read_doodle(blue)
    assert (seen["plan"]["legs"], seen["view"]) == (2, "front") and "facing us" in asked[0]
    assert coach.read_doodle(blue, legs=3)["plan"]["legs"] == 3 and "exactly 3 legs" in asked[1]
    answer["object"] = True  # a car shows two of its four wheels
    assert coach.read_doodle(blue)["plan"]["legs"] == 4
    answer["legs"] = 2  # a bicycle is still made from the side
    assert coach.read_doodle(blue)["view"] == "side"
    answer.update(object=False, legs=0)
    assert coach.read_doodle(blue)["plan"]["legs"] == 0
    for odd in ("4", None, "four"):
        answer["legs"] = odd
        assert coach.read_doodle(blue)["plan"]["legs"] == 2, odd


def test_odd_papers_can_be_measured():
    for box in ((9, 9, 9, 9), (0, 200, 511, 201), (200, 0, 201, 511), (0, 0, 511, 511)):
        im = Image.new("RGB", (512, 512), "white")
        ImageDraw.Draw(im).rectangle(box, "black")
        assert coach.measure(im)[0] < 3, box
    assert coach.measure(Image.new("RGB", (512, 512), "white")) == (0, False)
