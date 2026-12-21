"""The public API, run locally against a stand-in for Modal. Needs: pip install "fastapi[standard]" httpx"""
import re, time, pathlib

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
