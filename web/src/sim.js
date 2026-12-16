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
    this.mass = Array.from(this.model.body_mass).slice(0, this.meta.bodies); // creature only, no obstacles
    this.parts = this.shapes();
    this.reset();
  }

  reset() {
    this.mj.mj_resetData(this.model, this.data);
    this.mj.mj_forward(this.model, this.data);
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
      const mix = 1 - Math.exp(-h / 0.08);
      const ctrl = data.ctrl;
      for (let i = 0; i < this.blend.length; i++) {
        const b = this.blend[i];
        b.amp += (gait.amp[i] - b.amp) * mix;
        b.offset += (gait.offset[i] - b.offset) * mix;
        b.phase += wrap(gait.phase[i] - b.phase) * mix;
        ctrl[i] = b.offset + this.throttle * b.amp * Math.sin(this.phase + b.phase);
      }
      this.phase = (this.phase + TAU * gait.freq * (sprint ? 1.3 : 1) * h) % TAU;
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
    const up = M.upright * (this.dazed > 0 ? 0.1 : 1); // a knocked creature loses its balance help
    f[6 + 3] = up * r(1, 2) - 0.12 * up * w[0];
    f[6 + 4] = -up * r(0, 2) - 0.12 * up * w[1];
    f[6 + 5] = -M.yaw * err - 0.15 * M.yaw * w[2];
    const drag = M.drag[this.world] * M.mass;
    f[6] = -drag * q[0] + (q[0] < 1.2 ? this.wind * M.mass : 0);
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
    this.mj.mj_forward(this.model, data);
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

  dispose() { this.data.delete(); this.model.delete(); }
}
