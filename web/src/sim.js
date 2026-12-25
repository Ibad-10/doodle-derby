// Live race physics. Mirrors assist() and rollout() in server/sim.py: change both together.
// At throttle 1 with no steering, a gait plays back as it was trained.
// Racer runs on the old straight track. With race.road (from course/course.js) it is a RoadRacer: bends, hills and moving obstacles.
import { bestGear, GRIP, onRoad } from './course/ground.js';
import { area, drift, facing, gap, pose } from './course/obstacles.js';
import { makeDriver } from './course/driver.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Racer {
  /** creature: { race: { xml, meta }, gears: [{ gait }] } */
  constructor(mujoco, creature) {
    const { road, side = 0 } = creature.race;
    if (road && new.target === Racer) return new RoadRacer(mujoco, { ...creature, race: creature.race.laid ? creature.race : { ...creature.race, ...onRoad(creature.race, road) } });
    this.road = road;
    this.home = side;
    this.mj = mujoco;
    this.meta = creature.race.meta;
    this.gears = creature.gears;
    this.model = mujoco.MjModel.from_xml_string(creature.race.xml);
    this.raw = new mujoco.MjData(this.model);
    this.data = this.look();
    let x = 0;
    this.edges = this.meta.track.map(([, len]) => (x += len));
    this.finishX = x;
    this.mass = Array.from(this.model.body_mass).slice(0, this.meta.bodies); // creature only, no obstacles
    this.parts = this.shapes();
    this.reset();
  }

  /** How the numbers in the physics are read. */
  look() { return this.raw; }

  reset() {
    this.mj.mj_resetData(this.model, this.raw);
    this.mj.mj_forward(this.model, this.raw);
    Object.assign(this, {
      k: 0, phase: 0, acc: 0, gear: 0, throttle: 0, heading: 0, stamina: 1,
      falls: 0, downFor: 0, jumpWait: 0, dazed: 0, hitWait: 0, ghost: 0, slow: 0, wind: 0, markX: 0, hitsBy: {}, waited: 0, finishedAt: null, events: [],
    });
    this.moveObstacles();
    const { amp, offset, phase } = this.gears[0].gait; // blending smooths gear changes; the throttle alone ramps up the start
    this.blend = offset.map((o, i) => ({ offset: o, amp: amp[i], phase: phase[i] }));
  }

  get x() { return this.data.qpos[0]; }
  get y() { return this.data.qpos[1]; }
  /** Metres along the road and metres left of its middle. */
  get s() { return this.x; }
  get side() { return this.y; }
  get speed() { return this.data.qvel[0]; }
  get time() { return this.k * this.meta.dt; }
  get progress() { return clamp(this.x / this.finishX, 0, 1); }
  get world() { return this.meta.track[this.segment()][0]; }

  segment() {
    const i = this.edges.findIndex((e) => this.x <= e);
    return i < 0 ? this.edges.length - 1 : i;
  }

  /** controls: { throttle 0..1, steer -1..1 (positive = left), gear, jump, sprint } */
  update(seconds, controls) {
    this.events.length = 0;
    this.acc = Math.min(this.acc + seconds, 0.1); // never spiral after a slow frame
    while (this.acc >= this.meta.dt) {
      this.acc -= this.meta.dt;
      this.step(controls);
    }
    return this.events;
  }

  step(c) {
    const { mj, model, data, meta } = this;
    const dt = meta.dt;
    if (c.gear != null && c.gear !== this.gear && this.gears[c.gear]) {
      this.gear = c.gear;
      this.events.push({ type: 'gear', gear: c.gear });
    }
    const gait = this.gears[this.gear].gait;
    const sprint = c.sprint && this.stamina > 0.02 && c.throttle > 0;
    this.stamina = clamp(this.stamina + (sprint ? -dt / 2.5 : dt / 7), 0, 1);
    if (this.k % meta.ctrl_every === 0) {
      const h = dt * meta.ctrl_every;
      this.walk(gait, sprint ? 1.3 : 1, h);
      // Steering turns the target heading; letting go swings it back down the track.
      this.heading += c.steer ? c.steer * 1.4 * h : -this.heading * 1.2 * h;
      this.heading = clamp(this.heading, -0.9, 0.9);
      this.assist();
    }
    this.throttle += clamp((c.throttle || 0) - this.throttle, -dt * 4, dt * 2.5);
    this.jumpWait -= dt;
    if (c.jump && this.jumpWait <= 0 && this.downFor === 0 && data.qpos[2] < meta.z0 * 1.35) {
      data.qvel[2] += 3.2;
      this.jumpWait = 1.1;
      this.events.push({ type: 'jump' });
    }
    this.dazed = Math.max(0, this.dazed - dt);
    this.hitWait -= dt;
    this.ghost = Math.max(0, this.ghost - dt); // just got up: obstacles pass through, so nobody is trapped
    if (meta.obstacles?.length) { this.moveObstacles(); if (this.k % meta.ctrl_every === 0) this.checkHit(); }
    const before = this.segment();
    mj.mj_step(model, this.raw);
    this.k++;
    if (this.segment() !== before) this.events.push({ type: 'terrain', world: this.world });
    this.checkFall(dt);
    if (this.finishedAt === null && this.x >= this.finishX) {
      this.finishedAt = this.time;
      this.events.push({ type: 'finish', time: this.time });
    }
  }

  /** Moves the legs through the gait, at `pace` times its learned rhythm. */
  walk(gait, pace, h) {
    const mix = 1 - Math.exp(-h / 0.08);
    const ctrl = this.data.ctrl;
    for (let i = 0; i < this.blend.length; i++) {
      const b = this.blend[i];
      b.amp += (gait.amp[i] - b.amp) * mix;
      b.offset += (gait.offset[i] - b.offset) * mix;
      b.phase += wrap(gait.phase[i] - b.phase) * mix;
      ctrl[i] = b.offset + this.throttle * b.amp * Math.sin(this.phase + b.phase);
    }
    this.phase = (this.phase + TAU * gait.freq * pace * h) % TAU;
  }

  assist() {
    const { data, meta: M } = this;
    const R = data.xmat, q = data.qvel, f = data.xfrc_applied; // body 1 = torso
    const r = (i, j) => R[9 + 3 * i + j];
    const w = [0, 1, 2].map((i) => r(i, 0) * q[3] + r(i, 1) * q[4] + r(i, 2) * q[5]);
    const err = wrap(Math.atan2(r(1, 0), r(0, 0)) - this.heading);
    const up = M.upright * (this.dazed > 0 ? 0.1 : 1); // a knocked creature loses its balance help
    f[6 + 3] = up * r(1, 2) - 0.12 * up * w[0];
    f[6 + 4] = -up * r(0, 2) - 0.12 * up * w[1];
    f[6 + 5] = -M.yaw * err - 0.15 * M.yaw * w[2];
    const drag = M.drag[this.world] * M.mass;
    f[6] = -drag * q[0] + (q[0] < 1.2 ? this.wind * M.mass : 0);
    f[7] = -drag * q[1];
    this.scales();
  }

  /** Belly scales: easy forwards, hard sideways. */
  scales() {
    const { data, meta: M } = this, R = data.xmat, f = data.xfrc_applied;
    if (M.scales) {
      const V = data.cvel, P = data.xipos, C = data.subtree_com;
      for (let b = 2; b < this.mass.length; b++) {
        const o = [0, 1, 2].map((i) => P[3 * b + i] - C[3 + i]);
        const vx = V[6 * b + 3] + V[6 * b + 1] * o[2] - V[6 * b + 2] * o[1];
        const vy = V[6 * b + 4] + V[6 * b + 2] * o[0] - V[6 * b] * o[2];
        const sx = R[9 * b + 1], sy = R[9 * b + 4];
        const s = -M.scales * this.mass[b] * (vx * sx + vy * sy);
        f[6 * b] = s * sx;
        f[6 * b + 1] = s * sy;
      }
    }
  }

  /** Where obstacle o is at time t, in this racer's lane. Same for every racer, so it is fair. */
  obstaclePose(o, t) {
    if (o.kind === 'bauble') { // swings on a 2.4 m rope; its lowest point is about 0.25 m off the ground
      const a = 0.5 * Math.sin(1.9 * t + o.id);
      return { position: [o.x, 2.4 * Math.sin(a), 3.05 - 2.4 * Math.cos(a)], quaternion: [Math.cos(a / 2), Math.sin(a / 2), 0, 0] };
    }
    if (o.kind === 'snowball') { // rolls side to side
      const y = 1.25 * Math.sin(1.3 * t + o.id), roll = -y / o.size[0];
      return { position: [o.x, y, o.size[0]], quaternion: [Math.cos(roll / 2), Math.sin(roll / 2), 0, 0] };
    }
    // cane: turns about a post at the lane edge, 0.42 m off the ground
    const a = 2.1 * t + o.id, half = o.size[1], s = Math.SQRT1_2, c = Math.cos(a / 2), z = Math.sin(a / 2);
    return { position: [o.x + half * Math.sin(a), o.side * 1.0 - half * Math.cos(a), 0.42], quaternion: [c * s, c * s, z * s, z * s] };
  }

  moveObstacles() {
    (this.meta.obstacles || []).forEach((o, i) => {
      const p = this.obstaclePose(o, this.time);
      if (this.ghost > 0 || this.hitsBy[o.id] >= 2) p.position[2] -= 50; // two hits is enough from any one obstacle
      this.data.mocap_pos.set(p.position, 3 * i);
      this.data.mocap_quat.set(p.quaternion, 4 * i);
    });
  }

  /** Live obstacles to draw: [{ id, kind, size, position, quaternion (w,x,y,z) }]. A cane's long axis is local z. */
  obstacles() {
    return (this.meta.obstacles || []).map((o) => ({ ...o, ...this.obstaclePose(o, this.time) }));
  }

  /** The next obstacle within reach, and whether it will be out of the way on arrival. For CPU drivers and warnings. */
  threat(reach = 2.2) {
    const o = (this.meta.obstacles || []).find((b) => b.x > this.x - 0.2 && b.x - this.x < reach);
    if (!o) return null;
    const [px, py] = this.obstaclePose(o, this.time + Math.max(0, o.x - this.x) / Math.max(0.6, this.speed)).position;
    return { ...o, distance: o.x - this.x, clear: Math.abs(py - this.y) > 0.75 || Math.abs(px - o.x) > 0.6 };
  }

  checkHit() {
    if (this.hitWait > 0 || this.ghost > 0) return;
    const P = this.data.geom_xpos, M = this.data.geom_xmat;
    for (const o of this.meta.obstacles) {
      if (Math.abs(o.x - this.x) > 3 || this.hitsBy[o.id] >= 2) continue;
      const { position: c } = this.obstaclePose(o, this.time);
      const a = 2.1 * this.time + o.id; // points along the obstacle: one for a ball, five for a cane
      const pts = o.kind !== 'cane' ? [c] : [-1, -0.5, 0, 0.5, 1].map((k) => [c[0] + k * o.size[1] * Math.sin(a), c[1] - k * o.size[1] * Math.cos(a), c[2]]);
      for (const s of this.parts) for (const p of pts) {
        const ax = [2, 5, 8].map((i) => M[9 * s.geom + i]), d = [0, 1, 2].map((i) => p[i] - P[3 * s.geom + i]);
        const t = s.kind === 'sphere' ? 0 : clamp(d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2], -s.halfLength, s.halfLength);
        if (Math.hypot(d[0] - t * ax[0], d[1] - t * ax[1], d[2] - t * ax[2]) < s.radius + o.size[0] + 0.03) {
          this.dazed = 0.7;
          this.hitWait = 1.2;
          this.hitsBy[o.id] = (this.hitsBy[o.id] || 0) + 1;
          this.events.push({ type: 'hit', id: o.id, kind: o.kind });
          return;
        }
      }
    }
  }

  /** Controls for a CPU racer: right gear, waits briefly for obstacles. skill 0..1. Call once per frame. */
  autopilot(seconds, skill = 0.7) {
    const gear = Math.max(0, this.gears.findIndex((g) => g.world === this.world)), t = this.threat(1.6);
    const wait = t && !t.clear && !(this.hitsBy[t.id] >= 2) && this.waited < 1.5 * skill;
    this.waited = wait ? this.waited + seconds : t ? this.waited : 0;
    return { throttle: wait ? 0.1 : 0.85 + 0.15 * skill, gear };
  }

  /** Knock this creature, for example with a thrown snowball. Speeds in metres per second. */
  push(vx, vy, vz = 1) {
    const q = this.data.qvel;
    q[0] += clamp(vx, -4, 4); q[1] += clamp(vy, -4, 4); q[2] += clamp(vz, 0, 3);
    q[3] += clamp(vy, -4, 4); q[4] += clamp(vx, -4, 4);
    this.dazed = 0.7;
  }

  checkFall(dt) {
    const q = this.data.qpos;
    const broken = !Number.isFinite(q[0]) || Math.abs(q[2]) > 4 || Math.abs(this.data.qvel[0]) > 12; // solver blow-up
    const down = broken || (this.meta.legs > 0 && this.data.xmat[9 + 8] < 0.45); // legless bodies roll as they move
    // A tailwind builds up behind anyone who gets nowhere, so a wrong gear is slow but never a trap.
    this.wind = clamp(this.wind + (this.slow > 1.5 ? 1.5 : -0.25) * dt, 0, 2.5);
    if (!down) {
      this.downFor = 0;
      // Full throttle but no progress for three seconds: help it up where it stands.
      if (this.x > this.markX + 0.3 || this.throttle < 0.5) { this.slow = 0; this.markX = this.x; }
      else if ((this.slow += dt) > 3) this.standUp(q[0], 0);
      return;
    }
    if (this.downFor === 0) { this.falls++; this.events.push({ type: 'fall' }); }
    this.downFor += dt;
    if (this.downFor > 0.9 || broken) this.standUp(broken ? this.lastX || 0 : q[0], broken ? 0 : q[1]);
  }

  standUp(x, y) {
    const { data } = this;
    data.qpos.fill(0);
    data.qvel.fill(0);
    data.xfrc_applied.fill(0);
    data.qpos[0] = x; data.qpos[1] = y; data.qpos[2] = this.meta.z0 + 0.05; data.qpos[3] = 1;
    this.heading = 0; this.throttle = 0; this.phase = 0; this.downFor = 0; this.lastX = x;
    this.ghost = 2; this.slow = 0; this.markX = x;
    this.mj.mj_forward(this.model, this.raw);
    this.events.push({ type: 'up' });
  }

  /** Shapes to draw, in MuJoCo axes (z up). Static for the life of the racer. */
  shapes() {
    const m = this.model, out = [];
    for (let g = 0; g < m.ngeom; g++) {
      if (m.geom_bodyid[g] === 0 || m.geom_bodyid[g] >= this.meta.bodies) continue; // floor, obstacles
      out.push({ geom: g, body: m.geom_bodyid[g], kind: m.geom_type[g] === 2 ? 'sphere' : 'capsule',
        radius: m.geom_size[3 * g], halfLength: m.geom_size[3 * g + 1] });
    }
    return out;
  }

  dispose() { this.raw.delete(); this.model.delete(); }
}

const EASY = 0.5, JUMP = 4.3, TAP = 0.4, WALK = 1.7, DRAG = 3.5, TOP = 2.8; // WALK and TOP: metres per second everybody can reach, and where running gets hard; DRAG: how fresh paint holds back
/** MuJoCo makes a new window on its memory whenever a field is read, and a step reads dozens. These are kept until its memory moves. */
class Windows { constructor(raw) { this.raw = raw; } }
for (const field of ['qpos', 'qvel', 'ctrl', 'xmat', 'xpos', 'xquat', 'xipos', 'cvel', 'subtree_com', 'geom_xpos', 'geom_xmat', 'xfrc_applied', 'mocap_pos', 'mocap_quat'])
  Object.defineProperty(Windows.prototype, field, { get() { const key = '_' + field, kept = this[key]; return kept?.length ? kept : (this[key] = this.raw[field]); } });

// After a fall: seconds flat on the ground, then seconds to get up. NUDGE: for one that is only stuck.
const LIE = 0.9, RISE = 1.2, NUDGE = 0.45;
/** 0 lying to 1 standing. The first push fails and it flops back. */
const heave = (u) => (u < 0.45 ? 0.22 * Math.sin((Math.PI * u) / 0.45) : ((v) => v * v * (3 - 2 * v))((u - 0.45) / 0.55));

/** A racer on a winding road in world coordinates. Same creature, same gaits; the ground, the help and the obstacles are the road's. */
class RoadRacer extends Racer {
  look() { return new Windows(this.raw); }
  /** Back to the start line, at this racer's own place across the road. */
  reset() {
    this.on = { s: 0, side: this.home };
    this.spans ??= this.road.obstacles.map(area);
    let n = 1;
    this.solids ??= this.road.obstacles.map((o) => { const first = n; return { first, end: (n += o.parts.filter((p) => p.role === 'solid').length) }; });
    this.poses ??= this.road.obstacles.map(() => null);
    this.sheet ??= Array.from(this.model.geom_type).indexOf(0);
    this.parked = this.road.obstacles.map(() => false);
    this.passes = {}; // obstacle id: race time until which it lets this racer through
    super.reset();
    Object.assign(this, {
      line: this.home, held: {}, tapAt: -9, lastTap: -9, borderAt: -9, boost: 0, chin: 0, pace: 0, steer: 0, sprinting: false, painted: 0, dye: 0, leaning: 0, nudge: [0, 0], best: 0, driver: null, remote: false, snaps: [],
      gear: bestGear(this.gears, this.road.surface(0)), lastWorld: this.road.surface(0),
    });
    this.settle();
    this.grip(this.lastWorld);
    this.girth ??= this.width();
    this.stand(0, this.home);
  }
  /** The legs take the present gear at once, without blending. */
  settle() {
    const { amp, offset, phase } = this.gears[this.gear].gait;
    this.blend = offset.map((o, i) => ({ offset: o, amp: amp[i], phase: phase[i] }));
  }

  get s() { return this.on.s; }
  get side() { return this.on.side; }
  /** Metres per second along the road. */
  get speed() { const q = this.data.qvel, g = this.g; return q[0] * g.fx + q[1] * g.fy + q[2] * g.fz; }
  get progress() { return clamp(this.s / this.road.length, 0, 1); }
  get world() { return this.road.surface(this.s); }
  segment() {
    const i = this.road.surfaces.findIndex((f) => this.s < f.to);
    return i < 0 ? this.road.surfaces.length - 1 : i;
  }

  /** Half the creature's width at rest, for the bots and for shoves. Also sets half its length. */
  width() {
    const P = this.data.geom_xpos, M = this.data.geom_xmat;
    const far = (p, axis) => Math.abs(P[3 * p.geom + axis]) + (p.kind === 'sphere' ? 0 : Math.abs(M[9 * p.geom + 3 * axis + 2]) * p.halfLength) + p.radius;
    this.half = Math.max(...this.parts.map((p) => far(p, 0)));
    return Math.max(...this.parts.map((p) => far(p, 1)));
  }

  grip(world) {
    if (this.sheet < 0) return;
    this.model.geom_friction[3 * this.sheet] = GRIP[world].friction;
    this.model.geom_solref.set(GRIP[world].solref, 2 * this.sheet);
  }

  /** Works out where on the road the body is, the road's direction there and the height above it. */
  locate() {
    const q = this.data.qpos;
    this.on = this.road.find(q[0], q[1], this.on.s);
    this.frame();
  }
  frame() {
    const q = this.data.qpos, p = this.road.at(this.on.s, this.on.side), c = 1 / Math.hypot(1, p.slope), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    this.g = { p, fx: cy * c, fy: sy * c, fz: p.slope * c, lx: -sy, ly: cy, nx: -cy * p.slope * c, ny: -sy * p.slope * c, nz: c };
    this.high = (q[0] - p.x) * this.g.nx + (q[1] - p.y) * this.g.ny + (q[2] - p.z) * c;
  }
  /** Slides the sheet of ground under the body, level with the road there. */
  moveGround() {
    const { p } = this.g;
    this.data.mocap_pos.set([p.x, p.y, p.z], 0);
    this.data.mocap_quat.set(facing(p), 0);
  }

  /** controls: { throttle, steer -1..1 (positive = left), jump, sprint, gear? }. Gears change by themselves when gear is left out. */
  step(c) {
    if (this.rising) return this.rise();
    const { mj, model, data, meta } = this, dt = meta.dt, tick = this.k % meta.ctrl_every === 0;
    const gear = c.gear ?? bestGear(this.gears, this.world);
    if (gear !== this.gear && this.gears[gear]) { this.gear = gear; this.events.push({ type: 'gear', gear }); }
    this.tap(!!c.sprint);
    this.sprinting = !!c.sprint && this.stamina > 0.02 && c.throttle > 0;
    this.stamina = clamp(this.stamina + (this.sprinting ? -dt / 2.5 : dt / 7), 0, 1);
    this.boost = Math.max(0, this.boost - dt);
    this.painted = Math.max(0, this.painted - dt);
    if (tick) {
      const h = dt * meta.ctrl_every;
      this.walk(this.gears[this.gear].gait, 1, h);
      // Steering aims across the road. Letting go swings back along it and keeps the place where you let go.
      this.steer = c.steer || 0;
      if (this.steer || this.dazed > 0) this.line = this.side;
      const aim = this.steer ? this.steer * 0.7 : clamp((this.line - this.side) * 0.8, -EASY, EASY);
      this.heading += (aim - this.heading) * (1 - Math.exp(-h / 0.13));
      this.pace += (this.speed - this.pace) * (1 - Math.exp(-h / 0.4));
      this.assist();
    }
    this.throttle += clamp((c.throttle || 0) - this.throttle, -dt * 4, dt * 2.5);
    this.jumpWait -= dt;
    if (c.jump && !this.held.jump && this.jumpWait <= 0 && this.downFor === 0 && this.stamina >= 0.25 && this.high < meta.z0 * 1.35 + 0.05) {
      this.lift(JUMP);
      this.jumpWait = 0.9;
      this.stamina -= 0.25;
      this.events.push({ type: 'jump' });
    }
    this.held.jump = !!c.jump; // one press, one jump: holding it down does nothing more
    this.dazed = Math.max(0, this.dazed - dt);
    this.hitWait = Math.max(0, this.hitWait - dt);
    this.ghost = Math.max(0, this.ghost - dt);
    this.moveGround();
    this.moveObstacles();
    if (tick) this.checkHit();
    const x = data.qpos[0], y = data.qpos[1];
    mj.mj_step(model, this.raw);
    this.k++;
    // After a blow-up MuJoCo puts the body back at the origin by itself.
    if (!(Math.hypot(data.qpos[0] - x, data.qpos[1] - y) < 0.5)) return this.standUp(this.best, 0);
    this.locate();
    if (this.world !== this.lastWorld) {
      this.lastWorld = this.world;
      this.borderAt = this.time;
      this.grip(this.world);
      this.events.push({ type: 'terrain', world: this.world });
      this.reward();
    }
    this.stayOn();
    this.checkFall(dt);
    this.best = Math.max(this.best, this.s);
    if (this.finishedAt === null && this.s >= this.road.length) {
      this.finishedAt = this.time;
      this.events.push({ type: 'finish', time: this.time });
    }
  }

  /** A press of Sprint close to a change of ground gives a boost. Hammering the button does not. */
  tap(down) {
    if (down && !this.held.sprint) {
      const hammering = this.time - this.lastTap < 0.6;
      this.lastTap = this.time;
      if (!hammering) { this.tapAt = this.time; this.reward(); }
    }
    this.held.sprint = down;
  }
  reward() {
    if (Math.abs(this.tapAt - this.borderAt) > TAP) return;
    this.tapAt = -9;
    this.borderAt = -99;
    this.boost = 1.1;
    this.events.push({ type: 'boost' });
  }

  /** Sets the speed away from the ground, whatever it was. */
  lift(up) {
    const q = this.data.qvel, g = this.g, add = up - (q[0] * g.nx + q[1] * g.ny + q[2] * g.nz);
    q[0] += add * g.nx; q[1] += add * g.ny; q[2] += add * g.nz;
  }
  /** Throws the body: speeds along the road, to the left and up, and a roll. */
  toss(along, left, up, roll = 0) {
    const q = this.data.qvel, g = this.g;
    q[0] = along * g.fx + left * g.lx + up * g.nx; q[1] = along * g.fy + left * g.ly + up * g.ny; q[2] = along * g.fz + up * g.nz;
    q[3] = roll; q[4] = 0; q[5] = 0;
  }
  /** Knock this creature, for example with a thrown snowball. Speeds along the road, to the left and up. */
  push(vx, vy, vz = 1) {
    const q = this.data.qvel, g = this.g, a = clamp(vx, -4, 4), b = clamp(vy, -4, 4), c = clamp(vz, 0, 3);
    q[0] += a * g.fx + b * g.lx + c * g.nx; q[1] += a * g.fy + b * g.ly + c * g.ny; q[2] += a * g.fz + c * g.nz;
    q[3] += b; q[4] += a;
    this.dazed = 0.7;
    this.hitWait = Math.max(this.hitWait, 1.2);
  }

  assist() {
    const { data, meta: M, g } = this, R = data.xmat, q = data.qvel, f = data.xfrc_applied; // body 1 = torso
    const r = (i, j) => R[9 + 3 * i + j], w = [0, 1, 2].map((i) => r(i, 0) * q[3] + r(i, 1) * q[4] + r(i, 2) * q[5]);
    const want = this.road.at(this.s + 0.3 + 0.25 * Math.max(0, this.pace)).yaw + this.heading, err = wrap(Math.atan2(r(1, 0), r(0, 0)) - want);
    // Standing still is harder than running, so slow racers get more balance help. So does one that slides along on its chin
    // for a while: that is not a fall, but it is slow. A knocked one loses its balance help.
    const tilted = M.legs > 0 && this.dazed <= 0 && r(0, 2) * g.nx + r(1, 2) * g.ny + r(2, 2) * g.nz < 0.87;
    this.chin = clamp(this.chin + (tilted ? 0.015 : -0.03), 0, 1);
    const up = M.upright * (this.dazed > 0 || this.downFor > 0 ? 0.1 : 1.6 + 2.5 * (1 - this.throttle) + 5 * this.chin), x = r(0, 2), y = r(1, 2), z = r(2, 2);
    f[9] = up * (y * g.nz - z * g.ny) - 0.12 * up * w[0]; // upright means square to the road, not to the sky
    f[10] = up * (z * g.nx - x * g.nz) - 0.12 * up * w[1];
    f[11] = -M.yaw * err - 0.15 * M.yaw * w[2];
    const along = this.speed, across = q[0] * g.lx + q[1] * g.ly, flying = this.high > M.z0 + 0.3, drag = M.drag[this.world];
    // A gait can settle into a shuffle after a bump. A push from behind brings it back near the speed it learned (over 4 s).
    const learned = this.gears[this.gear].distance / 4 || 0, fast = this.sprinting || this.boost > 0;
    const help = flying || this.downFor > 0 || this.dazed > 0 ? 0 : clamp(7 * (this.throttle * Math.max(WALK, (fast ? 1.2 : 0.8) * learned) - along), 0, 7);
    const heavy = flying ? 0 : -2.5 * Math.max(0, along - (fast ? TOP + 0.6 : TOP));
    // Uphill, 0.7 of the slope's pull is taken away. Boost and sprint push only on the ground.
    const forward = help + heavy + (along < 1.2 ? this.wind : 0) + Math.max(0, 0.7 * 9.81 * g.fz) + (flying ? (this.jumpWait > 0 ? -1.2 : 0) : this.boost > 0 ? 3 : this.sprinting ? 2.2 : 0) - (this.painted > 0 && !flying ? DRAG * Math.max(0, along - 0.35) : 0);
    const limit = this.road.width / 2 - 0.8, over = Math.max(0, Math.abs(this.side) - limit) * Math.sign(this.side);
    const left = (this.dazed > 0 ? 0 : this.steer ? clamp(3 * (this.steer * 1.7 - across), -4, 4) : clamp(1.6 * (this.line - this.side), -1.2, 1.2) - 0.8 * across)
      - 14 * over - (over * across > 0 ? 5 * across : 0);
    f[6] = M.mass * (forward * g.fx + left * g.lx - drag * q[0] + this.nudge[0]);
    f[7] = M.mass * (forward * g.fy + left * g.ly - drag * q[1] + this.nudge[1]);
    f[8] = M.mass * forward * g.fz;
    this.scales();
  }

  /** The edge is soft; this last line catches a hard throw. */
  stayOn() {
    const edge = this.road.width / 2 - 0.15, way = Math.sign(this.side), back = Math.abs(this.side) - edge;
    if (back <= 0) return;
    const { data, g } = this, out = Math.max(0, way * (data.qvel[0] * g.lx + data.qvel[1] * g.ly));
    data.qpos[0] -= way * back * g.lx; data.qpos[1] -= way * back * g.ly;
    data.qvel[0] -= way * out * g.lx; data.qvel[1] -= way * out * g.ly;
    this.on = { s: this.s, side: way * edge };
    this.frame();
  }

  /** Puts the obstacles near this racer in place, and the rest out of the way. */
  moveObstacles() {
    const safe = this.ghost > 0 || this.hitWait > 0, { obstacles } = this.road, { s } = this;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i], [from, to] = this.spans[i], { first, end } = this.solids[i];
      if (safe || s <= from - 2 || s >= to + 2 || this.passes[o.id] > this.time) {
        if (!this.parked[i]) for (let j = first; j < end; j++) this.data.mocap_pos[3 * j + 2] = -50;
        this.parked[i] = true;
        this.poses[i] = null;
        continue;
      }
      this.parked[i] = false;
      const P = this.poses[i] = pose(o, this.time), { mocap_pos, mocap_quat } = this.data;
      let j = first;
      o.parts.forEach((part, k) => {
        if (part.role !== 'solid') return;
        mocap_pos.set(P[k].position, 3 * j);
        mocap_quat.set(P[k].quaternion, 4 * j++);
      });
    }
  }

  /** Finds the first thing the body touches. Moving things throw it; a gentle touch is left to the physics. */
  checkHit() {
    this.leaning = Math.max(0, this.leaning - 0.002);
    if (this.finishedAt !== null) return;
    const G = this.data.geom_xpos, M = this.data.geom_xmat, X = this.data.qpos;
    for (const [i, o] of this.road.obstacles.entries()) if (this.poses[i]) for (const [k, part] of o.parts.entries()) {
      if (part.role === 'show') continue;
      const now = this.poses[i][k], [px, py, pz] = now.position;
      if (Math.hypot(px - X[0], py - X[1], pz - X[2]) > Math.hypot(...part.size) + 2) continue;
      for (const b of this.parts) for (const e of b.kind === 'sphere' ? [0] : [-1, 0, 1]) {
        const at = [0, 1, 2].map((a) => G[3 * b.geom + a] + e * b.halfLength * M[9 * b.geom + 3 * a + 2]);
        if (gap(part, now, ...at) < b.radius + 0.03) return this.hit(o, part, now, k, at);
      }
    }
  }
  hit(o, part, now, k, [x, y, z]) {
    const { g, time } = this;
    if (this.passes[o.id] > time - 0.05) { this.passes[o.id] = time + 0.3; return; } // still inside it when it turns solid again: wait
    if (part.role === 'launch') {
      this.passes[o.id] = time + 1.6;
      this.dazed = 0;
      this.toss(4.4, 0, 4.9);
      this.events.push({ type: 'launch', id: o.id, kind: o.kind });
      return;
    }
    if (part.role === 'splash') { this.passes[o.id] = time + 3; return this.paint(k, o.id); }
    const v = drift(now, pose(o, time - 0.02)[k], 0.02, x, y, z), q = this.data.qvel, d = gap(part, now, x, y, z);
    const n = [gap(part, now, x + 0.01, y, z), gap(part, now, x, y + 0.01, z), gap(part, now, x, y, z + 0.01)].map((a) => (a - d) * 100); // away from it
    const closing = n.reduce((sum, a, i) => sum + a * (v[i] - q[i]), 0);
    if (closing < 0.5 && (this.leaning += 0.01) < 0.45) return;
    this.leaning = 0;
    const left = (a) => a[0] * g.lx + a[1] * g.ly, pushed = left(v), ahead = v[0] * g.fx + v[1] * g.fy, off = left([this.data.qpos[0] - now.position[0], this.data.qpos[1] - now.position[1]]);
    let way = Math.sign(Math.abs(pushed) > 0.8 ? pushed : Math.abs(left(n)) > 0.3 ? left(n) : off) || 1;
    if (this.road.width / 2 - way * this.side < 1.6) way = -way; // never off the road
    const room = this.road.width / 2 - 0.8 - way * this.side;
    this.toss(clamp(1.8 + 0.4 * Math.max(0, ahead), 0, 4.5), way * Math.min(room, 1.5 + 0.35 * Math.abs(pushed), 3.6), 3.3, -way * 6);
    this.dazed = 0.7;
    this.hitWait = 1.2;
    this.passes[o.id] = time + 1.6;
    this.events.push({ type: 'hit', id: o.id, kind: o.kind });
  }

  /** Thick paint: slower for a few seconds, never a fall. colour is which bucket it came from. */
  paint(colour, id) {
    this.painted = 2.5;
    this.dye = colour;
    this.events.push({ type: 'paint', colour, id, kind: 'buckets' });
  }

  checkFall(dt) {
    const { data, g } = this, R = data.xmat;
    const broken = !Number.isFinite(this.high) || Math.abs(this.high) > 7 || Math.hypot(data.qvel[0], data.qvel[1]) > 14;
    const down = broken || (this.meta.legs > 0 && R[11] * g.nx + R[14] * g.ny + R[17] * g.nz < 0.45);
    this.wind = clamp(this.wind + (this.slow > 1 ? 2 : -0.25) * dt, 0, 2.5);
    if (!down) {
      this.downFor = 0;
      if (this.s > this.markX + 0.3 || this.throttle < 0.5) { this.slow = 0; this.markX = this.s; }
      else if ((this.slow += dt) > 2.2) this.getUp(NUDGE);
      return;
    }
    if (this.downFor === 0) { this.falls++; this.events.push({ type: 'fall' }); }
    if (this.high < this.meta.z0 + 0.35 || this.downFor === 0) this.downFor += dt; // the count starts on the ground
    if (broken) this.standUp(this.best, 0);
    else if (this.downFor > LIE) this.getUp(RISE);
  }

  /** Starts to get up where it lies. Until it stands nothing can touch it, and the physics waits. */
  getUp(seconds) {
    const { qpos } = this.data, from = Array.from(qpos), edge = this.road.width / 2 - 1, s = this.s, side = clamp(this.side, -edge, edge);
    this.stand(s, side, 0.05);
    const to = Array.from(qpos);
    if ([3, 4, 5, 6].reduce((sum, i) => sum + from[i] * to[i], 0) < 0) for (let i = 3; i < 7; i++) to[i] = -to[i];
    this.rising = { from, to, s, side, seconds, t: 0 };
    this.ghost = 2;
    this.pose(0);
  }
  /** Between lying (0) and standing (1). */
  pose(u) {
    const { qpos } = this.data, { from, to } = this.rising;
    for (let i = 0; i < qpos.length; i++) qpos[i] = from[i] + (to[i] - from[i]) * u;
    const size = Math.hypot(qpos[3], qpos[4], qpos[5], qpos[6]) || 1;
    for (let i = 3; i < 7; i++) qpos[i] /= size;
    this.mj.mj_forward(this.model, this.raw);
    this.locate();
  }
  rise() {
    const { rising, meta: { dt } } = this;
    this.k++;
    rising.t += dt;
    for (const time of ['dazed', 'hitWait', 'painted', 'boost']) this[time] = Math.max(0, this[time] - dt);
    this.jumpWait -= dt;
    this.stamina = Math.min(1, this.stamina + dt / 7);
    this.moveObstacles();
    if (rising.t >= rising.seconds) return this.standUp(rising.s, rising.side);
    const u = rising.t / rising.seconds;
    this.pose(rising.seconds === RISE ? heave(u) : u * u * (3 - 2 * u));
  }

  /** At rest on the road, facing along it. */
  stand(s, side, lift = 0.02) {
    const { data } = this, p = this.road.at(s, side), h = this.meta.z0 + lift;
    this.rising = null;
    data.qpos.fill(0);
    data.qvel.fill(0);
    data.xfrc_applied.fill(0);
    this.on = { s, side };
    this.frame();
    data.qpos.set([p.x + h * this.g.nx, p.y + h * this.g.ny, p.z + h * this.g.nz, ...facing(p)], 0);
    this.frame();
    this.moveGround();
    this.mj.mj_forward(this.model, this.raw);
  }
  standUp(s, side) {
    const edge = this.road.width / 2 - 1;
    side = clamp(side, -edge, edge);
    this.stand(s, side, 0.05);
    Object.assign(this, { heading: 0, throttle: 0, phase: 0, downFor: 0, ghost: 2, slow: 0, markX: s, line: side, pace: 0, dazed: 0 });
    this.events.push({ type: 'up' });
  }

  /** The buttons a computer driver presses now. The first call decides its skill and seed. */
  autopilot(_seconds, skill = 0.7, seed = 1) { return (this.driver ??= makeDriver(this, { skill, seed }))(); }

  /** Runs on for some ticks without physics, at its usual pace and in its place across the road; nothing can touch it.
   *  For computer racers far from the player on a slow phone. Physics can take over again at any moment. */
  glide(ticks) {
    const { road, data, meta, model } = this, seconds = ticks * meta.dt, world = this.world, gear = bestGear(this.gears, world);
    this.events.length = 0;
    this.k += ticks;
    if (gear !== this.gear) { this.gear = gear; this.events.push({ type: 'gear', gear }); }
    const usual = clamp(1.15 * this.gears[gear].distance / 4 || 0, 1.75, 2.75); // what whole races with physics come to, knocks included
    this.pace += (usual - this.pace) * (1 - Math.exp(-seconds / 0.5));
    this.line = clamp(this.line, -3.6, 3.6);
    const s = this.s + this.pace * seconds, side = this.side + (this.line - this.side) * (1 - Math.exp(-seconds));
    this.stand(s, side);
    this.throttle = 1;
    this.phase = (this.phase + TAU * this.gears[gear].gait.freq * seconds) % TAU;
    const { amp, offset, phase } = this.gears[gear].gait, { g } = this, joint = model.actuator_trnid, at = model.jnt_qposadr, range = model.jnt_range;
    for (let i = 0; i < amp.length; i++) { const j = joint[2 * i]; data.qpos[at[j]] = clamp(offset[i] + amp[i] * Math.sin(this.phase + phase[i]), range[2 * j], range[2 * j + 1]); }
    data.qvel.set([this.pace * g.fx, this.pace * g.fy, this.pace * g.fz], 0);
    this.mj.mj_forward(model, this.raw);
    Object.assign(this, { heading: 0, slow: 0, markX: s, ghost: 0, best: Math.max(this.best, s) });
    this.stamina = Math.min(1, this.stamina + seconds / 7);
    if (this.world !== this.lastWorld) { this.lastWorld = this.world; this.borderAt = this.time; this.grip(this.world); this.events.push({ type: 'terrain', world: this.world }); }
    if (s >= road.length) { this.finishedAt = this.time; this.events.push({ type: 'finish', time: this.time }); }
  }

  // Rooms. Each phone runs only its own animal and sends its pose; the others are drawn from the poses that arrive.
  /** This racer as a message for the others: see shared/protocol.ts. */
  poseOut(index = 0) {
    const q = this.data.qpos, out = new DataView(new ArrayBuffer(8 + 4 * q.length));
    [index, this.gear, Math.min(255, this.falls), Math.round(this.stamina * 255)].forEach((v, i) => out.setUint8(i, v));
    out.setFloat32(4, this.time, true);
    for (let i = 0; i < q.length; i++) out.setFloat32(8 + 4 * i, q[i], true);
    return out.buffer;
  }
  /** Takes a pose from another phone. From now on this racer is only drawn. Anything malformed or old is dropped. */
  poseIn(buffer) {
    const n = this.data.qpos.length, view = new DataView(buffer);
    if (view.byteLength !== 8 + 4 * n) return false;
    const t = view.getFloat32(4, true), q = Array.from({ length: n }, (_, i) => view.getFloat32(8 + 4 * i, true));
    if (!Number.isFinite(t) || t < 0 || t <= (this.snaps.at(-1)?.t ?? -1) || q.some((v) => !(Math.abs(v) < 1e4)) || !(Math.abs(Math.hypot(q[3], q[4], q[5], q[6]) - 1) < 0.1)) return false;
    Object.assign(this, { remote: true, gear: Math.min(view.getUint8(1), this.gears.length - 1), falls: view.getUint8(2), stamina: view.getUint8(3) / 255 });
    this.snaps.push({ t, q });
    if (this.snaps.length > 12) this.snaps.shift();
    return true;
  }
  /** Draws a remote racer as it was at race time t, between the two nearest poses. No physics step. */
  show(t) {
    this.events.length = 0;
    const S = this.snaps, i = S.findIndex((p) => p.t >= t), b = i < 0 ? S.at(-1) : S[i], a = (i < 0 ? S.at(-2) : S[i - 1]) ?? b;
    if (!b) return;
    const u = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1, { qpos, qvel } = this.data, flip = [3, 4, 5, 6].reduce((sum, j) => sum + a.q[j] * b.q[j], 0) < 0 ? -1 : 1;
    for (let j = 0; j < qpos.length; j++) qpos[j] = a.q[j] + (b.q[j] * (j > 2 && j < 7 ? flip : 1) - a.q[j]) * u;
    const size = Math.hypot(qpos[3], qpos[4], qpos[5], qpos[6]) || 1;
    for (let j = 3; j < 7; j++) qpos[j] /= size;
    if (b.t > a.t) for (let j = 0; j < 3; j++) qvel[j] = (b.q[j] - a.q[j]) / (b.t - a.t);
    this.k = Math.round(Math.max(0, t) / this.meta.dt);
    this.throttle = 1;
    this.phase = (TAU * this.gears[this.gear].gait.freq * t) % TAU;
    this.mj.mj_forward(this.model, this.raw);
    this.locate();
    const R = this.data.xmat, g = this.g;
    this.downFor = this.meta.legs > 0 && R[11] * g.nx + R[14] * g.ny + R[17] * g.nz < 0.45 ? 0.1 : 0;
    this.pace = this.speed;
    this.best = Math.max(this.best, this.s);
    if (this.finishedAt === null && this.s >= this.road.length) { this.finishedAt = t; this.events.push({ type: 'finish', time: t }); }
  }
  /** This phone drives the animal from its last pose, for a player who dropped out. */
  takeOver() {
    if (!this.remote) return;
    Object.assign(this, { remote: false, rising: null, snaps: [], heading: 0, line: this.side, slow: 0, markX: this.s, lastWorld: this.world, driver: null, ghost: 1 });
    this.settle();
    this.grip(this.world);
  }
}
