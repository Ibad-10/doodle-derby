"""Body builder, gaits and training. Pure MuJoCo + CMA-ES: no Modal, no LLM.

A trained gait is four plain arrays, so the browser can play it back exactly:
    target[i] = offset[i] + amp[i] * sin(2*pi*freq*t + phase[i])
"""
import multiprocessing
import math

import cma
import mujoco
import numpy as np

# drag: 1/s pull on the body. Sand grips a little and drags; ice barely grips; mud holds you back; jelly bounces.
WORLDS = {
    "sand": {"friction": 0.6, "drag": 0.6, "solref": "0.05 1"},
    "ice": {"friction": 0.12, "drag": 0.0, "solref": "0.02 1"},
    "snow": {"friction": 0.35, "drag": 0.3, "solref": "0.04 1"},
    "grass": {"friction": 0.9, "drag": 0.05, "solref": "0.03 1"},
    "mud": {"friction": 0.45, "drag": 1.2, "solref": "0.08 1"},
    "jelly": {"friction": 0.7, "drag": 0.8, "solref": "0.09 0.15"},
}
LEGGED = ("trot", "hop", "bound", "ripple")
LEGLESS = ("inchworm", "slither")
DT, CTRL_EVERY, SEGMENTS = 0.005, 2, 7


def clamp(v, lo, hi, default):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return default
    return min(hi, max(lo, v)) if math.isfinite(v) else default


def clean_plan(raw):
    """Turn any model output into a body that is safe to simulate."""
    raw = raw if isinstance(raw, dict) else {}
    return {
        "name": str(raw.get("name") or "mystery beast")[:40],
        "legs": int(clamp(raw.get("legs"), 0, 8, 4)),
        "leg_length": clamp(raw.get("leg_length"), 0.25, 1.1, 0.6),
        "leg_thickness": clamp(raw.get("leg_thickness"), 0.03, 0.09, 0.05),
        "foot_size": clamp(raw.get("foot_size"), 0.04, 0.13, 0.07),
        "body_length": clamp(raw.get("body_length"), 0.4, 1.4, 0.9),
        "body_height": clamp(raw.get("body_height"), 0.2, 0.6, 0.36),
        "neck": clamp(raw.get("neck"), 0.0, 0.8, 0.2),
        "head": clamp(raw.get("head"), 0.07, 0.24, 0.13),
        "tail": clamp(raw.get("tail"), 0.0, 0.8, 0.2),
    }


def styles_for(plan):
    n = plan["legs"]
    if n == 0:
        return list(LEGLESS)
    return ["hop"] if n == 1 else ["trot", "hop"] if n == 2 else list(LEGGED)


def leg_slots(plan):
    """(x along the body from -1 to 1, side) per leg. An odd leg goes back centre."""
    n, pairs = plan["legs"], plan["legs"] // 2
    if n == 1:
        return [(0.0, 0)]
    front_only = pairs == 1 and n == 2
    back = 0.0 if n % 2 else -0.8
    xs = [0.0] if front_only else np.linspace(0.8, back, pairs) if pairs > 1 else [0.8]
    return [(float(x), s) for x in xs for s in (1, -1)] + ([(-0.8, 0)] if n % 2 else [])


def _v(*a):
    return " ".join(f"{x:.4f}" for x in a)


def course(track):
    """Race obstacles, about one every 5 m. sim.js moves them. Low bodies pass under baubles and canes."""
    finish, kinds = sum(t[1] for t in track), ("snowball", "bauble", "cane")
    size = {"snowball": [0.34], "bauble": [0.4], "cane": [0.07, 0.65]}
    return [{"id": i, "kind": kinds[i % 3], "x": 5.0 + 5.0 * i, "size": size[kinds[i % 3]], "side": 1 if i % 2 else -1}
            for i in range(int((finish - 7.0) // 5) + 1)]


def build(plan, track, obstacles=False):
    """Return (xml, meta). track is a list of (world, length in metres). Obstacles are for races, never training."""
    L, r = plan["body_length"], plan["body_height"] / 2
    floor, x = [], -6.0
    for k, (w, length) in enumerate(track):
        W, length = WORLDS[w], length + (6.0 if k == 0 else 0) + (12.0 if k == len(track) - 1 else 0)
        floor.append(f'<geom name="floor{k}" type="box" pos="{_v(x + length / 2, 0, -0.5)}" size="{_v(length / 2, 12, 0.5)}" '
                     f'contype="1" conaffinity="2" priority="1" friction="{W["friction"]} 0.01 0.001" solref="{W["solref"]}"/>')
        x += length
    joints, acts = [], []
    if plan["legs"] == 0:
        seg, rad = max(0.14, L / 5), max(0.07, r * 0.55)
        body, z0, reach = "", rad + 0.01, 0.25
        for i in range(SEGMENTS):
            if i == 0:
                body += f'<body name="torso" pos="0 0 {z0:.4f}"><freejoint/>'
            else:
                body += (f'<body name="s{i}" pos="{-seg:.4f} 0 0">'
                         f'<joint name="p{i}" type="hinge" axis="0 1 0" range="-60 60"/>'
                         f'<joint name="y{i}" type="hinge" axis="0 0 1" range="-60 60"/>')
                joints += [{"name": f"p{i}", "kind": "pitch", "i": i}, {"name": f"y{i}", "kind": "yaw", "i": i}]
            body += f'<geom type="capsule" fromto="0 0 0 {-seg:.4f} 0 0" size="{rad * (1 - 0.06 * i):.4f}"/>'
        body += "</body>" * SEGMENTS
    else:
        half, th, foot = plan["leg_length"] / 2, plan["leg_thickness"], plan["foot_size"]
        reach, many = plan["leg_length"], plan["legs"] >= 6
        splay0 = 0.75 if many else 0.15
        z0 = plan["leg_length"] * math.cos(splay0) + foot + r * 0.3 + 0.02
        body = (f'<body name="torso" pos="0 0 {z0:.4f}"><freejoint/>'
                f'<geom type="capsule" fromto="{-L / 2:.4f} 0 0 {L / 2:.4f} 0 0" size="{r:.4f}"/>')
        a, n = 0.9, plan["neck"]
        hx, hz = L / 2 + n * math.cos(a) + r * 0.5, n * math.sin(a) + r * 0.4
        body += (f'<geom type="capsule" fromto="{_v(L / 2, 0, 0, hx, 0, hz)}" size="{r * 0.4:.4f}" density="200"/>'
                 f'<geom type="sphere" pos="{_v(hx, 0, hz)}" size="{plan["head"]:.4f}" density="200"/>')
        if plan["tail"]:
            t = plan["tail"]
            body += f'<geom type="capsule" fromto="{_v(-L / 2, 0, 0, -L / 2 - t, 0, t * 0.3)}" size="0.03" density="200"/>'
        for i, (lx, side) in enumerate(leg_slots(plan)):
            s = side * math.sin(splay0) * half
            c = math.cos(splay0) * half if side else half
            body += (f'<body name="hip{i}" pos="{_v(lx * L / 2, side * r * 0.9, -r * 0.3)}">'
                     f'<joint name="s{i}" type="hinge" axis="1 0 0" range="-45 45"/>'
                     f'<joint name="h{i}" type="hinge" axis="0 1 0" range="-70 70"/>'
                     f'<geom type="capsule" fromto="{_v(0, 0, 0, 0, s, -c)}" size="{th:.4f}"/>'
                     f'<body name="knee{i}" pos="{_v(0, s, -c)}">'
                     f'<joint name="k{i}" type="hinge" axis="0 1 0" range="-20 110"/>'
                     f'<geom type="capsule" fromto="{_v(0, 0, 0, 0, s, -c)}" size="{th * 0.85:.4f}"/>'
                     f'<geom name="foot{i}" type="sphere" pos="{_v(0, s, -c)}" size="{foot:.4f}"/></body></body>')
            joints += [{"name": f"{p}{i}", "kind": k, "i": i, "x": lx, "side": side}
                       for p, k in (("s", "splay"), ("h", "hip"), ("k", "knee"))]
        body += "</body>"

    def assemble(kp):
        a = "".join(f'<position joint="{j["name"]}" kp="{kp:.2f}" kv="{kp * 0.05:.3f}" ctrlrange="-1.9 1.9" '
                    f'forcerange="{-kp * 1.2:.2f} {kp * 1.2:.2f}"/>' for j in joints)
        # Elliptic cones: the default pyramid lets creatures skate diagonally for free.
        return (f'<mujoco><option timestep="{DT}" integrator="implicitfast" cone="elliptic" impratio="5"/>'
                '<default><geom contype="2" conaffinity="1" density="600"/><joint damping="0.5" armature="0.02"/></default>'
                f'<worldbody>{"".join(floor)}{body}</worldbody><actuator>{a}</actuator></mujoco>')

    things = course(track) if obstacles else []
    for o in things:  # after the creature, so its body numbers never change
        shape = (f'type="capsule" size="{o["size"][0]} {o["size"][1]}" quat="0.70711 0.70711 0 0"' if o["kind"] == "cane"
                 else f'type="sphere" size="{o["size"][0]}"')
        body += (f'<body name="ob{o["id"]}" mocap="true" pos="{o["x"]} 0 -5"><geom {shape} contype="1" conaffinity="2" '
                 'friction="0.4 0.01 0.001"/></body>')
    m = mujoco.MjModel.from_xml_string(assemble(10))
    mass = float(m.body_subtreemass[1])
    kp = 180.0 if plan["legs"] == 0 else 16 * mass * 9.81 * reach / plan["legs"]
    # Balance help, in training and in the race alike. Two legs need the most.
    help_ = {0: 0.3, 1: 2.2, 2: 1.15, 3: 0.7}.get(plan["legs"], 0.35)
    sail = 0.45 * plan["leg_length"] if plan["legs"] == 2 else 0.0  # tall two-legged bodies won every race without it
    return assemble(kp), {
        "joints": joints, "mass": mass, "reach": reach, "z0": z0, "legs": plan["legs"],
        "upright": help_ * mass * 9.81 * reach, "yaw": 0.5 * mass * 9.81 * reach,
        "track": [list(t) for t in track], "drag": {k: v["drag"] + (sail if k != "ice" else 0.0) for k, v in WORLDS.items()},
        "scales": 25.0 if plan["legs"] == 0 else 0.0, "dt": DT, "ctrl_every": CTRL_EVERY,
        "bodies": m.nbody - len(things), "obstacles": things,
    }


def clean_recipe(raw, plan):
    raw = raw if isinstance(raw, dict) else {}
    ok = styles_for(plan)
    return {
        "style": raw.get("style") if raw.get("style") in ok else ok[0],
        "stance": clamp(raw.get("stance"), 0, 0.5, 0.0),
        "crouch": clamp(raw.get("crouch"), 0, 0.6, 0.15),
        "max_freq": clamp(raw.get("max_freq"), 1.0, 3.5, 2.6),
        "w_steady": clamp(raw.get("w_steady"), 0, 3, 0.5),
        "w_effort": clamp(raw.get("w_effort"), 0, 1, 0.1),
    }


def leg_phase(style, j, n_legs):
    x, side, pair = j["x"], j["side"], j["i"] // 2
    if style == "hop":
        return 0.0
    if style == "bound":
        return 0.0 if x > 0 else 1.0
    if style == "ripple":
        return 2.0 * pair / max(1, n_legs // 2) + (side < 0)
    return float((pair + (side < 0)) % 2)  # trot: diagonal pairs


N_PARAMS = 6
sig = lambda v: 1 / (1 + math.exp(-max(-30, min(30, v))))


def gait(params, recipe, meta):
    """Decode six numbers into per-joint arrays."""
    p, st = params, recipe["style"]
    freq = 0.6 + (recipe["max_freq"] - 0.6) * sig(p[0])
    amp, phase, off = [], [], []
    for j in meta["joints"]:
        k = j["kind"]
        if k in ("pitch", "yaw"):
            on = k == ("pitch" if st == "inchworm" else "yaw")
            amp.append(0.9 * sig(p[1]) if on else 0.0)
            phase.append(math.pi * math.tanh(p[2]) * j["i"])
            off.append(0.35 * math.tanh(p[3]) if on else 0.0)
        elif k == "splay":
            amp.append(0.0); phase.append(0.0); off.append(j["side"] * recipe["stance"])
        else:
            ph, hip = leg_phase(st, j, meta["legs"]), k == "hip"
            amp.append(0.9 * sig(p[1 if hip else 3]))
            phase.append(math.pi * (ph + (0 if hip else p[5])))
            off.append((0.6 * math.tanh(p[2]) - recipe["crouch"]) if hip else (2 * recipe["crouch"] + 0.5 * math.tanh(p[4])))
    r = lambda v: [round(float(x), 5) for x in v]
    return {"style": st, "freq": round(freq, 5), "amp": r(amp), "phase": r(phase), "offset": r(off)}


TOP_SPEED, BAD = 9.0, int(mujoco.mjtWarning.mjWARN_BADQACC)


class Sim:
    def __init__(self, plan, track):
        self.xml, self.meta = build(plan, track)
        self.m = mujoco.MjModel.from_xml_string(self.xml)
        self.d = mujoco.MjData(self.m)
        self.feet = [g for g in range(self.m.ngeom) if (mujoco.mj_id2name(self.m, 5, g) or "").startswith("foot")]
        self.edges = np.cumsum([t[1] for t in track])

    def assist(self, heading=0.0):
        """Balance, heading, drag and snake scales. web/src/sim.js mirrors this."""
        m, d, M = self.m, self.d, self.meta
        R = d.xmat[1].reshape(3, 3)
        w = R @ d.qvel[3:6]
        ku, ky = M["upright"], M["yaw"]
        err = math.atan2(R[1, 0], R[0, 0]) - heading
        err = math.atan2(math.sin(err), math.cos(err))
        d.xfrc_applied[1, 3] = ku * R[1, 2] - 0.12 * ku * w[0]
        d.xfrc_applied[1, 4] = -ku * R[0, 2] - 0.12 * ku * w[1]
        d.xfrc_applied[1, 5] = -ky * err - 0.15 * ky * w[2]
        k = min(int(np.searchsorted(self.edges, d.qpos[0])), len(self.edges) - 1)
        drag = M["drag"][M["track"][k][0]] * M["mass"]
        d.xfrc_applied[1, 0], d.xfrc_applied[1, 1] = -drag * d.qvel[0], -drag * d.qvel[1]
        if M["scales"]:  # belly scales: easy forwards, hard sideways
            for b in range(2, m.nbody):
                B = d.xmat[b].reshape(3, 3)
                v = d.cvel[b]
                o = d.xipos[b] - d.subtree_com[1]
                vx, vy = v[3] + v[1] * o[2] - v[2] * o[1], v[4] + v[2] * o[0] - v[0] * o[2]
                s = -M["scales"] * m.body_mass[b] * (vx * B[0, 1] + vy * B[1, 1])
                d.xfrc_applied[b, 0], d.xfrc_applied[b, 1] = s * B[0, 1], s * B[1, 1]

    def rollout(self, g, seconds=4.0, frames=None):
        m, d = self.m, self.d
        mujoco.mj_resetData(m, d)
        mujoco.mj_forward(m, d)
        amp, ph, off = map(np.array, (g["amp"], g["phase"], g["offset"]))
        n, tilt, slip, effort, fell, touches = int(seconds / DT), 0.0, 0.0, 0.0, None, 0
        for k in range(n):
            t = k * DT
            if k % CTRL_EVERY == 0:
                ramp = min(1.0, t / 0.4)
                d.ctrl[:] = off + ramp * amp * np.sin(2 * math.pi * g["freq"] * t + ph)
                self.assist()
            mujoco.mj_step(m, d)
            if k % 20 == 0:
                tilt += 1 - d.xmat[1][8]
                effort += float(np.mean(np.abs(d.actuator_force * d.actuator_velocity))) / M_(self)
                for c in range(d.ncon):
                    con = d.contact[c]
                    gi = con.geom2 if con.geom2 in self.feet else con.geom1
                    if gi in self.feet:
                        b = m.geom_bodyid[gi]
                        v, o = d.cvel[b], con.pos - d.subtree_com[1]
                        slip += abs(v[3] + v[1] * o[2] - v[2] * o[1]) > 0.4
                        touches += 1
            if frames is not None and k % 8 == 0:
                frames.append([round(float(v), 3) for v in d.qpos])
            if self.meta["legs"] and d.xmat[1][8] < 0.45:
                fell = t
                break
            # A solver blow-up flings the body away. Count it as a fall, or the optimiser learns to cheat.
            if not math.isfinite(d.qpos[0]) or abs(d.qpos[2]) > 2.5 or abs(d.qvel[0]) > TOP_SPEED or d.warning[BAD].number:
                fell = t
                break
        s = max(1, k // 20 + 1)
        lean = "forward" if d.xmat[1][2] > 0.4 else "backward" if d.xmat[1][2] < -0.4 else "sideways"
        return {"distance": float(d.qpos[0]), "drift": float(abs(d.qpos[1])), "wobble": tilt / s, "effort": effort / s,
                "slip": slip / max(1, touches), "fell_at": fell, "fell_dir": lean if fell is not None else None}


def M_(sim):
    return sim.meta["mass"] * 9.81


def score(r, rec):
    if r["fell_at"] is not None:
        if not math.isfinite(r["distance"]):
            return -9.0
        return -4 + r["fell_at"] + 0.2 * max(-5, min(5, r["distance"]))
    return r["distance"] - 0.2 * r["drift"] - rec["w_steady"] * r["wobble"] * 4 - rec["w_effort"] * r["effort"]


_worker = None


def _open_worker(plan, world):
    global _worker
    _worker = Sim(plan, [(world, 40.0)])


def _attempt(job):
    x, recipe, seconds = job
    return _worker.rollout(gait(x, recipe, _worker.meta), seconds)


def train(plan, world, recipe, gens=14, pop=12, seed=1, start=None, seconds=4.0, cores=1):
    """Learn one gait. Returns the gait plus the telemetry the coach reads. Same answer for any number of cores."""
    if cores > 1:
        with multiprocessing.get_context("fork").Pool(cores, _open_worker, (plan, world)) as pool:
            return _train(plan, world, recipe, gens, pop, seed, start, seconds, lambda jobs: pool.map(_attempt, jobs, chunksize=1))
    _open_worker(plan, world)
    return _train(plan, world, recipe, gens, pop, seed, start, seconds, lambda jobs: list(map(_attempt, jobs)))


def lean(frames):
    """How far the body tips over while it runs, in degrees (90th percentile). frames hold qpos; 3 to 6 is the torso's turn."""
    up = sorted(math.degrees(math.acos(max(-1.0, min(1.0, 1 - 2 * (q[4] ** 2 + q[5] ** 2))))) for q in frames)
    return round(up[int(len(up) * 0.9)]) if up else 0


def _train(plan, world, recipe, gens, pop, seed, start, seconds, attempt_all):
    sim = Sim(plan, [(world, 40.0)])
    x0 = list(start) if start and len(start) == N_PARAMS else [0.3, -0.6, 0.0, -0.6, 0.0, 0.5]
    es = cma.CMAEvolutionStrategy(x0, 0.35 if start else 0.8, {"popsize": pop, "seed": seed, "verbose": -9})
    best, falls, dirs, curve, first = (-1e9, None, None), 0, {}, [], None
    for _ in range(gens):
        X = es.ask()
        R = attempt_all([(x, recipe, seconds) for x in X])
        F = [score(r, recipe) for r in R]
        es.tell(X, [-f for f in F])
        for x, r, f in zip(X, R, F):
            if r["fell_at"] is not None:
                falls += 1
                dirs[r["fell_dir"]] = dirs.get(r["fell_dir"], 0) + 1
                first = x if first is None else first
            if f > best[0]:
                best = (f, list(map(float, x)), r)
        curve.append(round(best[2]["distance"], 2))
    g, frames, flop = gait(best[1], recipe, sim.meta), [], []
    sim.rollout(g, seconds, frames)
    if first is not None:
        sim.rollout(gait(first, recipe, sim.meta), 2.0, flop)
    r = best[2]
    return {"recipe": recipe, "world": world, "gait": g, "params": best[1], "curve": curve, "tries": gens * pop,
            "distance": round(r["distance"], 2), "falls": falls, "fall_rate": round(falls / (gens * pop), 2),
            "fell_mostly": max(dirs, key=dirs.get) if dirs else None, "still_falls": r["fell_at"] is not None,
            "lean": lean(frames) if plan["legs"] else 0, "wobble": round(r["wobble"], 3), "slip": round(r["slip"], 2), "frames": frames, "flop": flop}
