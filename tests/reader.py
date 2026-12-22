"""How well does the drawing reader name real drawings? Asks Mistral only: no Modal, no training. Needs .env.

python tests/reader.py             the code in this folder, 3 readings of each drawing
python tests/reader.py main        the reader as it is on another branch or commit, to compare
"""
import base64, concurrent.futures, json, os, pathlib, subprocess, sys, types

ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "server"))
for row in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
    k, _, v = row.partition("=")
    if k.strip() in ("MISTRAL_API_KEY", "MISTRAL_MODEL") and v.strip():
        os.environ.setdefault(k.strip(), v.strip())

# file or saved rival: names that count as right, legs that count as right
CASES = {
    "idea-camel": ("camel dromedary", (4,)), "cat": ("cat kitten", (0, 2, 4)), "dog": ("dog puppy", (4,)), "horse": ("horse pony", (4,)),
    "idea-spider": ("spider", (8,)), "car": ("car", (4,)), "reindeer": ("reindeer deer", (4,)), "idea-dinosaur": ("dinosaur brachiosaurus diplodocus sauropod", (4,)),
    "rough camel": ("camel dromedary", (2, 4)), "rough penguin": ("penguin", (0, 2)), "rough spider": ("spider", (6, 7, 8)), "rough snake": ("snake", (0,)),
}


def reader(ref):
    if not ref:
        import coach
        return coach
    m = types.ModuleType("old_coach")
    exec(compile(subprocess.check_output(["git", "show", f"{ref}:server/coach.py"], cwd=ROOT).decode("utf-8"), f"{ref}:coach.py", "exec"), m.__dict__)
    return m


def drawing(name):
    if name.startswith("rough "):
        rivals = json.loads((ROOT / "web/public/fixtures/rivals-lake.json").read_text(encoding="utf-8"))
        return next(c["doodle"] for c in rivals if c["guess"] == name[6:])
    return "data:image/png;base64," + base64.b64encode((ROOT / f"toy/doodles/{name}.png").read_bytes()).decode()


def main(ref=None, times=3):
    coach = reader(ref)

    def read(name):
        _, im = coach.read_png(drawing(name))  # the same steps as the live game
        for left in (1, 0):
            try:
                seen = coach.read_doodle(coach.as_png(coach.only_creature(im)))
                return seen["guesses"][0]["name"].lower(), seen["plan"]["legs"]
            except Exception as e:
                if not left:
                    return f"no answer ({type(e).__name__})", None

    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        got = list(pool.map(read, [n for n in CASES for _ in range(times)]))
    named = legged = 0
    print(f"Reader: {ref or 'this folder'}")
    for i, (name, (words, legs)) in enumerate(CASES.items()):
        runs = got[i * times:(i + 1) * times]
        n = sum(any(w in words.split() for w in g.split()) for g, _ in runs)
        k = sum(x in legs for _, x in runs)
        named, legged = named + n, legged + k
        print(f"{name:15} name {n}/{times}  legs {k}/{times}  " + ", ".join(f"{g} ({x})" for g, x in runs))
    print(f"TOTAL name {named}/{len(got)}  legs {legged}/{len(got)}")


if __name__ == "__main__":
    main(*sys.argv[1:2])
