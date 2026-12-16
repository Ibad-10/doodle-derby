// Live race physics. Mirrors assist() and rollout() in server/sim.py: change both together.
// At throttle 1 with no steering, a gait plays back as it was trained.
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Racer {
  /** creature: { race: { xml, meta }, gears: [{ gait }] } */
  constructor(mujoco, creature) {
    this.mj = mujoco;
    this.meta = creature.race.meta;
    this.gears = creature.gears;
    this.model = mujoco.MjModel.from_xml_string(creature.race.xml);
    this.data = new mujoco.MjData(this.model);
    let x = 0;
    this.edges = this.meta.track.map(([, len]) => (x += len));
    this.finishX = x;
    this.mass = Array.from(this.model.body_mass);
    this.reset();
  }

  reset() {
    this.mj.mj_resetData(this.model, this.data);
    this.mj.mj_forward(this.model, this.data);
    Object.assign(this, {
      k: 0, phase: 0, acc: 0, gear: 0, throttle: 0, heading: 0, stamina: 1,
      falls: 0, downFor: 0, jumpWait: 0, finishedAt: null, events: [],
    });
    this.blend = this.gears[0].gait.offset.map((offset) => ({ offset, amp: 0, phase: 0 }));
    this.gears[0].gait.phase.forEach((p, i) => (this.blend[i].phase = p));
  }

  get x() { return this.data.qpos[0]; }
  get y() { return this.data.qpos[1]; }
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
    this.throttle += clamp((c.throttle || 0) - this.throttle, -dt * 4, dt * 2.5);
    if (this.k % meta.ctrl_every === 0) {
      const h = dt * meta.ctrl_every;
      const mix = 1 - Math.exp(-h / 0.08);
      const ctrl = data.ctrl;
      for (let i = 0; i < this.blend.length; i++) {
        const b = this.blend[i];
        b.amp += (gait.amp[i] - b.amp) * mix;
        b.offset += (gait.offset[i] - b.offset) * mix;
        b.phase += wrap(gait.phase[i] - b.phase) * mix;
        ctrl[i] = b.offset + this.throttle * b.amp * Math.sin(this.phase + b.phase);
      }
      this.phase = (this.phase + TAU * gait.freq * (sprint ? 1.3 : 1) * (0.5 + 0.5 * this.throttle) * h) % TAU;
      // Steering turns the target heading; letting go swings it back down the track.
      this.heading += c.steer ? c.steer * 1.4 * h : -this.heading * 1.2 * h;
      this.heading = clamp(this.heading, -0.9, 0.9);
      this.assist();
    }
    this.jumpWait -= dt;
    if (c.jump && this.jumpWait <= 0 && this.downFor === 0 && data.qpos[2] < meta.z0 * 1.35) {
      data.qvel[2] += 3.2;
      this.jumpWait = 1.1;
      this.events.push({ type: 'jump' });
    }
    const before = this.segment();
    mj.mj_step(model, data);
    this.k++;
    if (this.segment() !== before) this.events.push({ type: 'terrain', world: this.world });
    this.checkFall(dt);
    if (this.finishedAt === null && this.x >= this.finishX) {
      this.finishedAt = this.time;
      this.events.push({ type: 'finish', time: this.time });
    }
  }

  assist() {
    const { data, meta: M } = this;
    const R = data.xmat, q = data.qvel, f = data.xfrc_applied; // body 1 = torso
    const r = (i, j) => R[9 + 3 * i + j];
    const w = [0, 1, 2].map((i) => r(i, 0) * q[3] + r(i, 1) * q[4] + r(i, 2) * q[5]);
    const err = wrap(Math.atan2(r(1, 0), r(0, 0)) - this.heading);
    f[6 + 3] = M.upright * r(1, 2) - 0.12 * M.upright * w[0];
    f[6 + 4] = -M.upright * r(0, 2) - 0.12 * M.upright * w[1];
    f[6 + 5] = -M.yaw * err - 0.15 * M.yaw * w[2];
    const drag = M.drag[this.world] * M.mass;
    f[6] = -drag * q[0];
    f[7] = -drag * q[1];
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

  checkFall(dt) {
    const q = this.data.qpos;
    const broken = !Number.isFinite(q[0]) || Math.abs(q[2]) > 6;
    const down = broken || (this.meta.legs > 0 && this.data.xmat[9 + 8] < 0.45);
    if (!down) { this.downFor = 0; return; }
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
    this.heading = 0; this.throttle = 0; this.downFor = 0; this.lastX = x;
    this.mj.mj_forward(this.model, data);
    this.events.push({ type: 'up' });
  }

  /** Shapes to draw, in MuJoCo axes (z up). Static for the life of the racer. */
  shapes() {
    const m = this.model, out = [];
    for (let g = 0; g < m.ngeom; g++) {
      if (m.geom_bodyid[g] === 0) continue; // floor
      out.push({ geom: g, body: m.geom_bodyid[g], kind: m.geom_type[g] === 2 ? 'sphere' : 'capsule',
        radius: m.geom_size[3 * g], halfLength: m.geom_size[3 * g + 1] });
    }
    return out;
  }

  dispose() { this.data.delete(); this.model.delete(); }
}
