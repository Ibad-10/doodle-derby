"""Just enough of Modal to run server/app.py on this machine: no account, no network, no cost."""
import contextlib, json, pathlib, sys, types

ROOT = pathlib.Path(__file__).parent.parent
FIXTURES = ROOT / "web/public/fixtures"


class Store(dict):
    def put(self, k, v, *, skip_if_exists=False):
        if skip_if_exists and k in self:
            return False
        self[k] = v
        return True


class Image:
    def __getattr__(self, name):
        return (lambda: contextlib.nullcontext()) if name == "imports" else (lambda *a, **k: self)


def load():
    """Import a fresh copy of the API. Returns (app module, its store, texts sent to ElevenLabs)."""
    same = lambda *a, **k: lambda f: f
    store, voiced = Store(), []
    fake = types.ModuleType("modal")
    fake.is_local = lambda: False
    fake.App = lambda *a: types.SimpleNamespace(function=same)
    fake.Image = types.SimpleNamespace(debian_slim=lambda **k: Image())
    fake.Secret = types.SimpleNamespace(from_dict=lambda d: d)
    fake.Dict = types.SimpleNamespace(from_name=lambda *a, **k: store)
    fake.concurrent, fake.asgi_app = same, same
    fake.exception = types.SimpleNamespace(TimeoutError=TimeoutError)
    sys.path.insert(0, str(ROOT / "server"))
    sys.modules.pop("app", None)
    before, sys.modules["modal"] = sys.modules.get("modal"), fake
    try:
        import app
    finally:
        sys.modules.pop("modal")
        if before:
            sys.modules["modal"] = before
    # The container keeps its data files in /data.
    where = lambda p: next((f for f in (FIXTURES / pathlib.Path(p).name, ROOT / "web/src" / pathlib.Path(p).name) if f.exists()), pathlib.Path(p)) if str(p).startswith("/data/") else pathlib.Path(p)
    app.pathlib = types.SimpleNamespace(Path=where)

    def post(url, **k):
        voiced.append(k["json"]["text"])
        return types.SimpleNamespace(status_code=200, content=b"ID3")

    app.httpx = types.SimpleNamespace(post=post)
    app.coach_run = types.SimpleNamespace(spawn=lambda *a: None)
    return app, store, voiced


def camel(cid="a" * 32):
    return {**json.loads((FIXTURES / "rivals-lake.json").read_text(encoding="utf-8"))[0], "id": cid, "guess": "camel", "roasts": ["That hump is a cry for help."]}
