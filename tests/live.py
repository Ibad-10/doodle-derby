"""Play one real drawing through the deployed backend. Costs a little credit. Run: python tests/live.py URL [word]"""
import json, pathlib, sys, time, urllib.request
URL, word = sys.argv[1].rstrip("/"), sys.argv[2] if len(sys.argv) > 2 else "camel"
def call(path, body=None):
    r = urllib.request.Request(URL + path, json.dumps(body).encode() if body is not None else None, {"content-type": "application/json"})
    return urllib.request.urlopen(r, timeout=60).read()
t = time.time()
call("/health"); print("cold start %.1fs" % (time.time() - t))
rid = "lake"
doodle = next(c["doodle"] for c in json.loads((pathlib.Path(__file__).parent.parent / "web/public/fixtures/rivals-lake.json").read_text()) if c["guess"] == word)
t = time.time(); cid = json.loads(call("/creatures", {"riddle_id": rid, "doodle": doodle}))["id"]; n = 0
while time.time() - t < 150:
    r = json.loads(call(f"/creatures/{cid}?after={n}"))
    for e in r["events"]:
        n = e["i"] + 1
        print(f"{time.time() - t:5.1f}s [{e['t']:5.1f}] {e['type']:9} {e['text']}", (e.get("job") or {}).get("call_id", "") if e["type"] == "modal_job" else "")
    if r["done"]: break
    time.sleep(0.7)
c = r["creature"]; assert c and len(c["gears"]) == 2, "no creature"
print("ready in %.1fs" % (time.time() - t), [(g["label"], g["world"], g["distance"]) for g in c["gears"]])
print("debrief", json.loads(call("/debrief", {"id": cid, "place": 3, "time": 21.4, "falls": 2, "splits": [{"world": "sand", "seconds": 7, "gear": "trot"}, {"world": "ice", "seconds": 14, "gear": "trot"}]})))
while c.get("skin_url") and time.time() - t < 120:
    r = urllib.request.urlopen(URL + c["skin_url"], timeout=60); b = r.read()
    if r.status == 200:
        print("sculpture %.1fs after Done, %d KB" % (time.time() - t, len(b) // 1024), b[:4]); break
    time.sleep(2)
t = time.time(); a = call("/speak", {"text": "Down it goes! Blame the artist.", "mood": "fall", "id": cid}); print("voice", len(a), "bytes %.1fs" % (time.time() - t), a[:3])
