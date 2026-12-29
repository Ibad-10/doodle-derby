"""The public API, run locally against a stand-in for Modal. Needs: pip install "fastapi[standard]" httpx"""
import json, re, time, pathlib

import pytest

import fake_modal

ID = "a" * 32


@pytest.fixture
def api():
    from fastapi.testclient import TestClient
    app, store, voiced = fake_modal.load()
    store[f"{ID}:n"], store[f"{ID}:creature"] = 0, fake_modal.camel(ID)
    return TestClient(app.web()), store, voiced


def test_speak_refuses_text_the_game_did_not_write(api):
    web, _, voiced = api
    for body in ({"text": "Buy my coins today"}, {"text": "Buy my coins today", "id": ID}, {"text": "Is that a banker? I beg to disagree.", "id": ID},
                 {"text": "That hump is a cry for help."}, {"text": "The {guess} finishes 2nd!"}, {"text": "Ugly, but quick!", "id": "../x"}):
        r = web.post("/speak", json=body)
        assert r.status_code == (200 if body["text"].startswith("Ugly") else 403), body
    assert len(voiced) == 1


def test_speak_voices_every_line_the_game_uses(api):
    web, store, _ = api
    store[f"{ID}:said"] = ["Four legs. I expect trot to win."]
    lines = web.app.state.lines
    fixed = [t for group in lines.values() for cue in group.values() for t in cue]
    assert len(fixed) > 40
    for t in [*(t.replace("{guess}", "Camel") for t in fixed), "That hump is a cry for help.", "Four legs. I expect trot to win."]:
        assert web.post("/speak", json={"text": t, "id": ID, "mood": "roast"}).status_code == 200, t


def test_a_long_coach_line_is_cut_the_same_way_on_both_sides(api):
    web, store, _ = api
    store[f"{ID}:said"] = ["word " * 60]
    assert web.post("/speak", json={"text": "word " * 60, "id": ID}).status_code == 200


def test_recorded_workshop_can_still_be_voiced_without_a_live_creature(api):
    web, _, _ = api
    assert web.post("/speak", json={"text": "Is that a snake that forgot it was legless?", "id": "demo"}).status_code == 200
    assert web.post("/speak", json={"text": "The Penguin finishes 3rd!", "id": "practice-abc"}).status_code == 200


def test_the_browser_keeps_no_spoken_lines_of_its_own():
    """A line typed straight into speak() would be refused by the server and stay silent."""
    for f in (pathlib.Path(__file__).parent.parent / "web/src").glob("*.ts*"):
        assert not re.search(r"\bspeak\(\s*['\"`]", f.read_text(encoding="utf-8")), f.name


def score(web, seconds):
    return web.post("/scores", json={"id": ID, "time": seconds, "falls": 0}).status_code


def test_a_score_needs_a_race_that_really_took_that_long(api):
    web, store, _ = api
    assert score(web, 20) == 409  # no race was started
    assert web.post("/races", json={"id": ID}).status_code == 200
    assert score(web, 20) == 400  # claimed straight after the start
    web.post("/races", json={"id": ID})
    store[f"{ID}:race"] = time.time() - 24
    assert score(web, 20) == 200
    assert score(web, 19) == 409  # one race, one score


def test_impossible_times_are_still_refused(api):
    web, store, _ = api
    web.post("/races", json={"id": ID})
    store[f"{ID}:race"] = time.time() - 60
    assert score(web, 3) == 400


def test_a_race_needs_a_known_creature(api):
    assert api[0].post("/races", json={"id": "b" * 32}).status_code == 404


@pytest.fixture
def machines(monkeypatch):
    """The API plus a list of every machine it wakes."""
    from types import SimpleNamespace as N
    from fastapi.testclient import TestClient
    monkeypatch.setenv("ROOM_KEY", "k" * 32)
    app, store, _ = fake_modal.load()
    woken = []
    app.modal.Function = N(from_name=lambda a, f: N(spawn=lambda *x: woken.append("clay")))
    app.gait_try = N(spawn=lambda *x: woken.append("training"))
    return TestClient(app.web()), woken


def test_reading_a_riddle_wakes_nothing(machines):
    web, woken = machines
    assert web.get("/riddle").status_code == 200 and not woken


def test_a_room_wakes_training_for_every_player_within_the_limit(machines):
    web, woken = machines
    room = {"x-room-key": "k" * 32}
    assert web.post("/warm", json={"kind": "clay"}, headers=room).status_code == 200
    web.post("/warm", json={"kind": "training", "count": 2}, headers=room)
    assert woken.count("clay") == 1 and woken.count("training") == 16
    assert web.post("/warm", json={"kind": "training", "count": 900}, headers=room).status_code == 422
    assert web.post("/warm", json={"kind": "coffee"}, headers=room).status_code == 422


def test_a_stranger_can_only_wake_one_players_worth_a_few_times(machines):
    web, woken = machines
    for _ in range(40):
        web.post("/warm", json={"kind": "training", "count": 5}, headers={"x-room-key": "wrong"})
    assert woken.count("training") == 8 * 12


def test_the_warm_up_job_does_no_training():
    app, _, _ = fake_modal.load()
    assert app.gait_try(None, None, None) is None


def test_the_race_of_the_day_has_its_own_board_and_a_list_of_winners(api):
    web, store, _ = api
    turns = re.search(r"TURNS = (\[.*?\])", (pathlib.Path(__file__).parent.parent / "shared/worlds.ts").read_text(encoding="utf-8"))[1].replace("'", '"')
    riddles, now = {r["id"]: r for r in json.loads((pathlib.Path(__file__).parent.parent / "web/public/fixtures/riddles.json").read_text(encoding="utf-8"))}, int(time.time() // 86400)
    ground = lambda day: riddles[json.loads(turns)[day % 6]]["track"]
    def race(day, seconds, track=None):
        store[f"{ID}:creature"]["race"]["meta"]["track"] = track or ground(day)
        web.post("/races", json={"id": ID})
        store[f"{ID}:race"] = time.time() - 60
        return web.post("/scores", json={"id": ID, "time": seconds, "falls": 0, "day": day})
    store[f"board:day:{now - 3}"] = [{"id": "c", "nickname": "Old Winner", "creature": "Cat", "guess": "cat", "time": 21.0, "falls": 0}]
    assert race(now, 30).json()["rank"] == 1
    got = web.get(f"/leaderboard?day={now}").json()
    assert [r["time"] for r in got["today"]] == [30]
    assert [(w["day"], w["nickname"] == "Old Winner") for w in got["week"]] == [(now - 3, True), (now, False)]
    assert race(now - 1, 30).status_code == 200, "a race that began before midnight"
    assert race(now - 2, 30).status_code == race(now + 1, 30).status_code == 400
    assert race(now, 30, ground(now + 1)).status_code == 400, "trained for another course"
    assert race(now, 14).status_code == 400, "nobody runs an 84 m road in 14 s, however short the training track was"
    assert web.get(f"/leaderboard?day={now - 5}").status_code == 400
    assert not web.get(f"/leaderboard?riddle_id={json.loads(turns)[now % 6]}").json(), "the old boards stay apart"
