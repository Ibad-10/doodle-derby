"""Record one real coaching session from the live API as the offline demo (web/public/fixtures/workshop.json)."""
import json, pathlib, sys, time, urllib.request

OUT = pathlib.Path(__file__).parents[1] / "web/public/fixtures"


def call(url, body=None):
    q = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                               headers={"content-type": "application/json", "user-agent": "doodle-derby"})
    return json.load(urllib.request.urlopen(q, timeout=40))


if __name__ == "__main__":
    api = sys.argv[1].rstrip("/")
    camel = next(c for c in json.loads((OUT / "rivals-lake.json").read_text("utf8")) if c["name"].lower() == "camel")
    cid = call(api + "/creatures", {"riddle_id": "lake", "doodle": camel["doodle"], "legs": 4})["id"]
    events, creature, end = {}, None, time.time() + 120
    while time.time() < end:
        got = call(f"{api}/creatures/{cid}?after={max(events, default=-1)}")
        events |= {e["i"]: e for e in got["events"]}
        creature = got["creature"] or creature
        if got["done"]:
            break
        time.sleep(0.7)
    log = [e for _, e in sorted(events.items()) if e["type"] != "sculpture" and (e.get("job") or {}).get("key") != "sculpture"]
    assert creature and creature["gears"] and not any(e["type"] == "error" for e in log), "not a clean session, try again"
    creature |= {"id": "demo", "cpu": False, "skin_url": None}
    (OUT / "workshop.json").write_text(json.dumps({"events": log, "creature": creature}, separators=(",", ":")), "utf8")
    for e in log:
        print(e["t"], e["type"], e["text"][:150], (e.get("job") or {}).get("why", ""))
