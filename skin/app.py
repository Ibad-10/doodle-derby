"""doodle-derby-skin: a child's doodle -> clay picture (FLUX.2 klein 4B) -> textured GLB (Stable Fast 3D).

Called from the game's own Modal app:
    make_skin = modal.Function.from_name("doodle-derby-skin", "make_skin")
    out = make_skin.remote(doodle_data_url, plan, notes, colors)

It never raises: every failure comes back as ok=False with a plain-English reason.
"""

import modal

APP_NAME = "doodle-derby-skin"
FLUX_ID = "black-forest-labs/FLUX.2-klein-4B"  # Apache 2.0. Never the 9B.
SF3D_ID = "stabilityai/stable-fast-3d"  # gated, needs HF_TOKEN at build time only
TRIPO_ID = "stabilityai/TripoSR"  # MIT, fallback
SF3D_SHA = "ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2"
TRIPO_SHA = "107cefdc244c39106fa830359024f6a2f1c78871"
MAX_GLB = 1_450_000  # stay under the 1.5 MB limit with a margin

app = modal.App(APP_NAME)

# torchmcubes needs a CUDA compile; TripoSR only needs marching cubes, so give it skimage's.
TORCHMCUBES_SHIM = '''
import numpy as np, torch
from skimage.measure import marching_cubes as _mc
def marching_cubes(vol, thresh):
    v, f, _, _ = _mc(vol.detach().float().cpu().numpy(), thresh)
    v = np.ascontiguousarray(v[:, ::-1])  # torchmcubes returns (z, y, x); TripoSR flips it back
    return torch.from_numpy(v.astype(np.float32)), torch.from_numpy(np.ascontiguousarray(f[:, ::-1]).astype(np.int64))
'''


def _b64(s):
    import base64

    return base64.b64encode(s.encode()).decode()


def _download():
    """Runs once at image build. HF_TOKEN comes from the secret as an env var; it is never written to disk."""
    import os, sys

    from huggingface_hub import snapshot_download

    # subfolders only: the repo also has an 8 GB single-file checkpoint we do not need
    snapshot_download(FLUX_ID, allow_patterns=["model_index.json", "scheduler/*", "text_encoder/*", "tokenizer/*", "transformer/*", "vae/*"])
    snapshot_download(SF3D_ID)
    snapshot_download(TRIPO_ID)
    snapshot_download("facebook/dinov2-large", allow_patterns=["*.json"])
    snapshot_download("facebook/dino-vitb16", allow_patterns=["*.json"])
    import rembg

    rembg.new_session("u2net")
    sys.path[:0] = ["/opt/sf3d", "/opt/triposr", "/opt/shim"]
    # instantiate once so anything the configs pull in lands in the cache (no GPU here, so failures are tolerated)
    try:
        from sf3d.system import SF3D

        SF3D.from_pretrained(SF3D_ID, config_name="config.yaml", weight_name="model.safetensors")
        print("sf3d build-time load ok")
    except Exception as e:
        print("sf3d build-time load skipped:", type(e).__name__, str(e)[:200])
    try:
        from tsr.system import TSR

        TSR.from_pretrained(TRIPO_ID, config_name="config.yaml", weight_name="model.ckpt")
        print("triposr build-time load ok")
    except Exception as e:
        print("triposr build-time load skipped:", type(e).__name__, str(e)[:200])
    os.environ.pop("HF_TOKEN", None)


image = (
    modal.Image.from_registry("nvidia/cuda:12.6.3-devel-ubuntu22.04", add_python="3.11")
    .apt_install("git", "build-essential", "libgl1", "libglib2.0-0")
    .uv_pip_install("torch==2.7.1", "torchvision==0.22.1", index_url="https://download.pytorch.org/whl/cu126")
    .uv_pip_install(
        "transformers==4.57.6",  # 5.x breaks SF3D's vendored dinov2; 4.57 still has Qwen3 for FLUX.2 klein
        "diffusers==0.38.0",
        "accelerate==1.10.1",
        "huggingface-hub==0.36.0",
        "safetensors>=0.8.0,<0.9",
        "einops==0.7.0",
        "jaxtyping==0.2.31",
        "omegaconf==2.3.0",
        "open_clip_torch==2.24.0",
        "trimesh==4.4.1",
        "numpy==1.26.4",
        "rembg==2.0.57",
        "onnxruntime==1.20.1",
        "opencv-python-headless==4.10.0.84",
        "pynanoinstantmeshes==0.0.3",
        "gpytoolbox==0.2.0",
        "scikit-image==0.24.0",
        "xatlas==0.0.9",
        "imageio==2.36.1",
        "pillow==10.4.0",
        "setuptools==69.5.1",
        "wheel",
        "ninja",
    )
    .env({
        "HF_HOME": "/models/hf",
        "U2NET_HOME": "/models/u2net",
        "TORCH_CUDA_ARCH_LIST": "8.6;8.9",
        "USE_CUDA": "1",
        "USE_NATIVE_ARCH": "0",  # the build box CPU is not the GPU box CPU
        "MAX_JOBS": "8",
    })
    .run_commands(
        f"git clone https://github.com/Stability-AI/stable-fast-3d /opt/sf3d && cd /opt/sf3d && git checkout {SF3D_SHA}",
        "cd /opt/sf3d && CC=gcc CXX=g++ LDSHARED='g++ -shared' python -m pip install --no-build-isolation ./texture_baker ./uv_unwrapper",
        f"git clone https://github.com/VAST-AI-Research/TripoSR /opt/triposr && cd /opt/triposr && git checkout {TRIPO_SHA}",
        "mkdir -p /opt/shim/torchmcubes",
        f"echo {_b64(TORCHMCUBES_SHIM)} | base64 -d > /opt/shim/torchmcubes/__init__.py",
    )
    .env({"PYTHONPATH": "/opt/sf3d:/opt/triposr:/opt/shim"})
    .run_function(_download, secrets=[modal.Secret.from_name("huggingface")])
    .env({"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"})
)

with image.imports():
    # heavy imports live in global scope so the CPU memory snapshot captures them (58 s of a cold start without it)
    import base64, io, json, sys, threading, time
    import numpy as np
    from PIL import Image

    import rembg
    import torch
    from diffusers import Flux2KleinPipeline

    try:
        from sf3d.system import SF3D
        from sf3d.utils import resize_foreground

        SF3D_IMPORT_ERROR = None
    except Exception as e:  # TripoSR fallback still works
        SF3D, SF3D_IMPORT_ERROR = None, f"{type(e).__name__}: {e}"[:300]


# ---------------------------------------------------------------- prompt

_NAMED = {
    "white": (245, 245, 245), "light grey": (190, 190, 190), "grey": (128, 128, 128), "charcoal": (60, 60, 60),
    "black": (20, 20, 20), "red": (200, 40, 40), "dark red": (130, 30, 30), "pink": (240, 150, 180),
    "orange": (240, 140, 40), "golden yellow": (230, 180, 50), "yellow": (240, 220, 60), "cream": (240, 225, 180),
    "tan": (200, 150, 90), "brown": (140, 90, 40), "dark brown": (90, 55, 30), "olive green": (120, 130, 50),
    "green": (70, 150, 70), "dark green": (40, 90, 50), "teal": (40, 140, 140), "sky blue": (120, 180, 230),
    "blue": (50, 90, 200), "navy blue": (40, 55, 90), "purple": (120, 70, 160), "plum purple": (95, 75, 110),
    "lilac": (190, 160, 220),
}


def colour_name(hex_code):
    try:
        h = hex_code.strip().lstrip("#")
        rgb = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    except Exception:
        return None
    return min(_NAMED, key=lambda n: sum((a - b) ** 2 for a, b in zip(_NAMED[n], rgb)))


WHEELED = ("car", "truck", "bus", "van", "taxi", "lorry", "tractor", "train", "bike", "bicycle", "motorbike", "motorcycle",
           "scooter", "skateboard", "kart", "jeep", "wheel", "tank", "racecar", "race car", "firetruck", "fire engine", "ambulance")
SLITHER = ("snake", "worm", "eel", "caterpillar", "slug", "serpent", "centipede", "millipede")


def _has(text, words):
    import re

    return any(re.search(rf"\b{re.escape(w)}s?\b", text) for w in words)


def faces_us(plan):
    """Drawn from the front on one or two legs, like a person or a robot. Four-legged animals are always made in profile."""
    return plan.get("view") == "front" and 1 <= int(plan.get("legs", 0) or 0) <= 2


def build_prompt(plan, notes, colors):
    legs = max(0, int(plan.get("legs", 0) or 0))
    name = str(plan.get("name") or "creature")[:40]
    about = f"{name} {notes or ''} {plan.get('guess', '')}".lower()
    wheels = bool(plan.get("wheels")) or _has(about, WHEELED)
    if wheels:  # whatever plan["legs"] says, a car is a car
        leg_txt = ("It is a vehicle: a chunky clay toy with round clay wheels touching the ground and NO legs and NO feet at all. "
                   "Show it from the side so every wheel on the near side is visible.")
    elif legs == 0 and _has(about, SLITHER):
        leg_txt = ("It has NO legs and NO feet at all. Its long body lies stretched out in a nearly straight line "
                   "along the ground from head to tail, not coiled, with only the head slightly raised.")
    elif legs == 0:
        leg_txt = "It has NO legs, NO feet and NO stand or pedestal; its own body rests directly on the ground."
    elif legs == 2:
        leg_txt = "It stands upright on exactly 2 legs" + (", one left and one right" if faces_us(plan) else "") + ". It has only those 2 legs, never 4."
    elif legs % 2 == 0:
        leg_txt = f"It has exactly {legs} legs ({legs // 2} on each side), every leg separate and clearly visible, and no other legs."
    else:
        leg_txt = f"It has exactly {legs} legs, every leg separate and clearly visible, and no other legs."
    names = list(dict.fromkeys(n for n in (colour_name(c) for c in (colors or [])[:3]) if n))
    col_txt = ("Colour each part as in the doodle: keep every colour exactly where the child put it"
               + (f" (the colours are {', '.join(names[:-1]) + ' and ' + names[-1] if len(names) > 1 else names[0]})" if names else "")
               + ", and do not add any other colour.")
    notes = " ".join(str(plan.get("parts") or notes or "").split())[:260]
    # A name pulls in the whole animal: "elephant" gave a two-legged doodle with arms four legs and a trunk. So only a sure name on a side view is used.
    front = faces_us(plan)
    if front or float(plan.get("sure", 1) or 0) < 0.6:
        name = "made-up creature"
    return " ".join(p for p in [
        f"Turn this child's doodle of a {name} into a real 3D soft clay toy figure, fully volumetric and solid (not flat, not a line drawing).",
        f"Keep the doodle's own shape and funny proportions exactly (sizes of head, body, {'arms and legs' if front else 'neck, legs and tail'} as drawn), "
        "even if they look wrong; do not make it realistic. The child must recognise their own drawing.",
        leg_txt,
        col_txt,
        "Make only the creature itself: add nothing that is not in the doodle, no extra wheels, hats, snow, stars, ground or base.",
        notes and f"Notes about the creature (leave out anything in them that is not part of its body): {notes}.",
        "Seen exactly from the front, facing the camera, in the same pose and outline as the doodle, arms and all, the whole body in frame, standing on the ground." if front else
        "Seen exactly from the side, a profile view: it faces the right edge of the picture, the whole body in frame, standing on the ground.",
        f"Plain {'light blue' if is_pale(colors) else 'white'} background, soft even studio light, nothing else in the picture.",
    ] if p)


def is_pale(colors):
    """White or very pale main colour: a white background would be cut away with the creature, so use light blue."""
    try:
        h = str((colors or [])[0]).strip().lstrip("#")
        r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    except Exception:
        return False
    return 0.299 * r + 0.587 * g + 0.114 * b > 0.78 and max(r, g, b) - min(r, g, b) < 0.25


# ---------------------------------------------------------------- checks

def shape_checks(rgba):
    """Is the cut-out a solid toy, or flat / line-art? Uses the rembg alpha as the foreground."""
    a = np.asarray(rgba)[..., 3] > 127
    area = int(a.sum())
    total = a.size
    if area < 50:
        return {"fg_frac": 0.0, "fill": 0.0, "edge_ratio": 1.0, "shade_std": 0.0}, "the clay picture came out empty"
    ys, xs = np.nonzero(a)
    bbox = (ys.max() - ys.min() + 1) * (xs.max() - xs.min() + 1)
    inner = a[1:-1, 1:-1] & a[:-2, 1:-1] & a[2:, 1:-1] & a[1:-1, :-2] & a[1:-1, 2:]
    perimeter = area - int(inner.sum())
    rgb = np.asarray(rgba)[..., :3].astype(np.float32) / 255
    lum = (rgb @ np.array([0.299, 0.587, 0.114], np.float32))[a]
    sat = (rgb.max(-1) - rgb.min(-1))[a]
    c = {
        "fg_frac": round(area / total, 4),        # share of the picture that is creature
        "fill": round(area / bbox, 4),            # how solid the creature's bounding box is
        "edge_ratio": round(perimeter / area, 4), # thin strokes have a lot of edge per pixel of area
        "shade_std": round(float(lum.std()), 4),  # clay has shading; a flat sticker has very little
        "sat_mean": round(float(sat.mean()), 4),
    }
    reason = None
    if c["fg_frac"] < 0.02:
        reason = "the creature in the clay picture was tiny or missing"
    elif c["edge_ratio"] > 0.09 or c["fill"] < 0.12:
        reason = "the clay picture came out as a thin line drawing instead of a solid toy"
    elif c["shade_std"] < 0.035 and c["sat_mean"] < 0.5:
        reason = "the clay picture came out flat, like a sticker, instead of a rounded toy"
    return c, reason


def mesh_checks(mesh):
    ext = np.ptp(np.asarray(mesh.vertices), axis=0)
    thin = float(ext.min() / max(ext.max(), 1e-9))
    return {"verts": int(len(mesh.vertices)), "faces": int(len(mesh.faces)), "thin_ratio": round(thin, 3)}


# ---------------------------------------------------------------- models

_M = {}


def _load():
    if "flux" in _M:
        return 0.0
    _M.clear()
    t = time.time()
    torch.backends.cuda.matmul.allow_tf32 = True
    if SF3D_IMPORT_ERROR:
        _M["sf3d_error"] = SF3D_IMPORT_ERROR

    def flux():
        _M["flux"] = Flux2KleinPipeline.from_pretrained(FLUX_ID, torch_dtype=torch.bfloat16).to("cuda")

    def sf3d():
        if SF3D is None:
            return
        try:
            m = SF3D.from_pretrained(SF3D_ID, config_name="config.yaml", weight_name="model.safetensors")
            _M["sf3d"] = m.to("cuda").eval()
        except Exception as e:  # fall back to TripoSR below
            _M["sf3d_error"] = f"{type(e).__name__}: {e}"[:300]

    def rembg_load():
        _M["rembg"] = rembg.new_session("u2net")

    # SF3D must be built before FLUX loads: accelerate's empty-weights init patches nn.Module globally while
    # diffusers loads, so a model built on another thread at the same time ends up on the meta device.
    th = threading.Thread(target=rembg_load)
    th.start()
    sf3d()
    flux()
    th.join()
    if "flux" not in _M:
        raise RuntimeError("FLUX failed to load")
    return time.time() - t


def _triposr():
    if "tsr" not in _M:
        from tsr.system import TSR

        m = TSR.from_pretrained(TRIPO_ID, config_name="config.yaml", weight_name="model.ckpt")
        m.renderer.set_chunk_size(8192)
        _M["tsr"] = m.to("cuda")
    return _M["tsr"]


def smooth_clay(mesh, passes=2):
    """Two light Taubin passes so edges look like soft clay. Taubin does not shrink, so thin antlers, ears and tails
    survive. It runs on a welded copy, so UV-seam duplicates move together and no cracks open."""
    import trimesh

    v = np.asarray(mesh.vertices)
    _, first, inv = np.unique(np.round(v / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    welded = trimesh.Trimesh(vertices=v[first], faces=inv[np.asarray(mesh.faces)], process=False)
    trimesh.smoothing.filter_taubin(welded, lamb=0.5, nu=0.53, iterations=passes)
    mesh.vertices = np.asarray(welded.vertices)[inv]


def face_plus_x(mesh, front=False):
    """Turn the mesh so its face looks along +x. SF3D keeps the picture's axes: image-right is -x (camera on -z), and the
    prompt draws the body in profile facing right, so the face is -x. An elongated body may sit a little turned (a 3/4
    picture), so its long axis refines that within 50 degrees; round or upright bodies keep the rule. Returns degrees."""
    import trimesh

    if front:  # it looks at the camera, along -z
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [0, 1, 0]))
        return -90.0
    v = np.asarray(mesh.vertices)
    x, z = v[:, 0] - v[:, 0].mean(), v[:, 2] - v[:, 2].mean()
    c = np.cov(np.stack([x, z]))
    w, e = np.linalg.eigh(c)
    a = np.pi
    length = 4 * np.sqrt(max(w[1], 0)) # about the extent along the long axis
    height = np.ptp(v[:, 1])
    if w[1] / max(w[0], 1e-12) >= 3.0 and length > 1.3 * height:  # only clearly long, low bodies (camel, snake, car)
        dx, dz = e[:, 1]
        if dx > 0:
            dx, dz = -dx, -dz
        t = np.arctan2(dz, dx)
        if abs(np.arctan2(np.sin(t - np.pi), np.cos(t - np.pi))) <= np.radians(50):
            a = t
    mesh.apply_transform(trimesh.transformations.rotation_matrix(a, [0, 1, 0]))
    return float(np.degrees(a))


def mark_glb(glb, facing="+x"):
    """Write {"facing": "+x"} into the glTF extras of the scene and every node (GLTFLoader puts them in userData)."""
    import struct

    jl = struct.unpack_from("<I", glb, 12)[0]
    gj = json.loads(glb[20:20 + jl])
    for s in gj.get("scenes", []):
        s.setdefault("extras", {})["facing"] = facing
    for n in gj.get("nodes", []):
        n.setdefault("extras", {})["facing"] = facing
    js = json.dumps(gj, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    rest = glb[20 + jl:]
    return struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack("<II", len(js), 0x4E4F534A) + js + rest


def to_glb(mesh):
    """Export, shrinking textures until the GLB is under the size limit."""
    data = mesh.export(file_type="glb", include_normals=True)
    mat = getattr(getattr(mesh, "visual", None), "material", None)
    keys = ("baseColorTexture", "normalTexture", "metallicRoughnessTexture", "emissiveTexture", "occlusionTexture")
    for _ in range(3):
        if len(data) <= MAX_GLB or mat is None:
            break
        for k in keys:
            im = getattr(mat, k, None)
            if im is not None and hasattr(im, "resize"):
                setattr(mat, k, im.resize((max(64, im.width // 2), max(64, im.height // 2)), Image.LANCZOS))
        data = mesh.export(file_type="glb", include_normals=True)
    return data


def decode_doodle(doodle, pale=False):
    """The doodle arrives cut out (transparent around the creature); lay it on the same background the prompt asks for."""
    raw = doodle.split(",", 1)[1] if doodle.startswith("data:") else doodle
    im = Image.open(io.BytesIO(base64.b64decode(raw)))
    im = im.convert("RGBA")
    bg = Image.new("RGBA", im.size, (200, 225, 250, 255) if pale else (255, 255, 255, 255))
    return Image.alpha_composite(bg, im).convert("RGB").resize((768, 768), Image.LANCZOS)


def _png(im):
    b = io.BytesIO()
    im.save(b, format="PNG", optimize=True)
    return b.getvalue()


def _run(doodle, plan, notes, colors, seconds, checks):
    cold = "flux" not in _M
    seconds["load"] = round(_load(), 2)
    checks["cold"] = cold
    checks["pale"] = is_pale(colors)
    src = decode_doodle(doodle, checks["pale"])
    prompt = build_prompt(plan or {}, notes, colors)
    checks["prompt"] = prompt

    clay = rgba = None
    reason = None
    seconds["flux"] = seconds["check"] = 0.0
    for attempt, seed in enumerate((7, 1234)):
        t0 = time.time()
        with torch.inference_mode():
            out = _M["flux"](image=src, prompt=prompt, height=768, width=768, num_inference_steps=4, guidance_scale=1.0,
                             generator=torch.Generator("cuda").manual_seed(seed)).images[0]
        seconds["flux"] += round(time.time() - t0, 2)
        t0 = time.time()
        cut = rembg.remove(out, session=_M["rembg"])
        c, reason = shape_checks(cut)
        seconds["check"] += round(time.time() - t0, 2)
        checks[f"image_{attempt + 1}"] = {**c, "seed": seed, "problem": reason}
        clay, rgba = out, cut
        if reason is None:
            break
    checks["attempts"] = attempt + 1
    clay_png = _png(clay)
    if reason is not None:
        return {"ok": False, "glb": None, "clay_png": clay_png,
                "reason": f"We tried twice, but {reason}, so we kept the plain clay body for this race."}

    t0 = time.time()
    mesh, used = None, None
    if "sf3d" in _M:
        try:
            with torch.inference_mode():
                mesh, _ = _M["sf3d"].run_image(resize_foreground(rgba, 0.85), bake_resolution=1024, remesh="none")
            used = "sf3d"
        except Exception as e:
            checks["sf3d_error"] = f"{type(e).__name__}: {e}"[:300]
    else:
        checks["sf3d_error"] = _M.get("sf3d_error", "not loaded")
    if mesh is None:
        from tsr.utils import resize_foreground as tsr_resize

        im = np.asarray(tsr_resize(rgba, 0.85)).astype(np.float32) / 255
        im = Image.fromarray((255 * (im[..., :3] * im[..., 3:] + 0.5 * (1 - im[..., 3:]))).astype(np.uint8))
        with torch.inference_mode():
            tsr = _triposr()
            mesh = tsr.extract_mesh(tsr([im], device="cuda"), True, resolution=160)[0]
        import trimesh

        # TripoSR is z-up; turn it into the same y-up frame as SF3D (TripoSR's own gradio app does the same)
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
        mesh.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [0, 1, 0]))
        used = "triposr"
    seconds["mesh3d"] = round(time.time() - t0, 2)
    checks["model_3d"] = used
    checks.update(mesh_checks(mesh))

    t0 = time.time()
    smooth_clay(mesh)
    checks["facing_deg"] = face_plus_x(mesh, faces_us(plan or {}))
    glb = mark_glb(to_glb(mesh))
    seconds["export"] = round(time.time() - t0, 2)
    checks["glb_bytes"] = len(glb)
    checks["peak_gpu_gb"] = round(torch.cuda.max_memory_allocated() / 1e9, 2)
    if len(glb) > 1_500_000:
        return {"ok": False, "glb": None, "clay_png": clay_png,
                "reason": "The 3D clay model came out too big to send to the race, so we kept the plain clay body."}
    if checks["thin_ratio"] < 0.08:
        return {"ok": False, "glb": None, "clay_png": clay_png,
                "reason": "The 3D clay model came out as a flat slab instead of a rounded toy, so we kept the plain clay body."}
    return {"ok": True, "glb": glb, "clay_png": clay_png, "reason": ""}


@app.function(
    image=image,
    gpu="L40S",
    min_containers=0,
    max_containers=2,
    scaledown_window=60,
    timeout=300,
    enable_memory_snapshot=True,
)
def make_skin(doodle: str, plan: dict, notes: str = "", colors: list = None) -> dict:
    t = time.time()
    seconds, checks = {}, {}
    if not doodle:  # warm-up: make_skin.spawn("", {}, "", []) when the drawing screen opens hides most of a cold start
        try:
            checks["cold"] = "flux" not in _M
            seconds["load"] = round(_load(), 2)
        except Exception as e:
            checks["error"] = f"{type(e).__name__}: {e}"[:400]
        seconds["total"] = round(time.time() - t, 2)
        return {"ok": False, "glb": None, "clay_png": None, "checks": checks, "seconds": seconds, "reason": "warm-up only"}
    try:
        out = _run(doodle, plan, notes, colors, seconds, checks)
    except Exception as e:
        out = {"ok": False, "glb": None, "clay_png": None,
               "reason": "Something went wrong while making the clay toy, so we kept the plain clay body."}
        checks["error"] = f"{type(e).__name__}: {e}"[:400]
    seconds["total"] = round(time.time() - t, 2)
    # plain Python types only, so callers can unpickle without numpy
    plain = json.loads(json.dumps({"checks": checks, "seconds": seconds}, default=lambda o: o.item() if hasattr(o, "item") else str(o)))
    return {**out, **plain}


@app.local_entrypoint()
def main(rivals: str = "reference/rivals-lake.json", only: str = "", out: str = "out", deployed: bool = False):
    """uvx modal run app.py [--deployed] -> runs the four rivals through make_skin and writes out/<id>.glb|png|json.
    --deployed calls the deployed function the way the game does (needed to measure memory-snapshot cold starts)."""
    import json, os, time as _t

    fn = modal.Function.from_name(APP_NAME, "make_skin") if deployed else make_skin
    os.makedirs(out, exist_ok=True)
    for c in json.load(open(rivals)):
        if only and only not in c["id"]:
            continue
        t0 = _t.time()
        r = fn.remote(c["doodle"], c["plan"], c.get("guess", ""), c.get("colors", []))
        wall = round(_t.time() - t0, 2)
        name = c["id"]
        if r.get("glb"):
            open(f"{out}/{name}.glb", "wb").write(r["glb"])
        if r.get("clay_png"):
            open(f"{out}/{name}_clay.png", "wb").write(r["clay_png"])
        meta = {k: r[k] for k in ("ok", "checks", "seconds", "reason")} | {"wall_s": wall}
        json.dump(meta, open(f"{out}/{name}.json", "w"), indent=1)
        print(name, "ok" if r["ok"] else "FAIL", wall, json.dumps(r["seconds"]), r["reason"])
