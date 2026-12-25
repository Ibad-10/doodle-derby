// Can the animals we already have turn, climb and jump, without new training? node lab/physics/terrain.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../../web/src/sim.js';
const mj = await loadMujoco();
const F = { sand: ['0.6', '0.05 1'], ice: ['0.12', '0.02 1'], snow: ['0.35', '0.04 1'], grass: ['0.9', '0.03 1'] };
const only = process.argv[2];

/** Ground pieces along x: [length, slope in degrees, drop before it]. Boxes, tops joined. */
function ground(pieces, world) {
  const [fr, so] = F[world]; let x = 0, z = 0, out = '';
  const box = (cx, cz, half, deg) => `<geom type="box" pos="${cx} 0 ${cz}" size="${half} 40 0.25" euler="0 ${-deg} 0" contype="1" conaffinity="2" priority="1" friction="${fr} 0.01 0.001" solref="${so}"/>`;
  out += box(-10, -0.25, 10, 0);
  for (const [len, deg, hole] of pieces) {
    if (hole) { x += hole; }
    const a = deg * Math.PI / 180, dx = len * Math.cos(a), dz = len * Math.sin(a);
    out += box(x + dx / 2 + Math.sin(a) * 0.25, z + dz / 2 - Math.cos(a) * 0.25, len / 2, deg);
    x += dx; z += dz;
  }
  return { xml: out, end: x };
}
class Lab extends Racer { // free heading and optional uphill push
  step(c) { this.want = c.want ?? 0; this.push0 = c.push ?? 0; super.step({ ...c, steer: 0 }); }
  assist() { this.heading = this.want; super.assist(); const f = this.data.xfrc_applied; f[6] += this.push0 * this.mass0; }
  get mass0() { return this.meta.mass; }
  standUp(x, y) { const z = this.floorZ ? this.floorZ(x) : 0; super.standUp(x, y); this.data.qpos[2] += z; this.mj.mj_forward(this.model, this.data); }
}
function make(c, world, g) {
  const xml = c.race.xml.replace(/<geom name="floor\d+"[^>]*\/>/g, '').replace(/<body name="ob\d+".*?<\/body>/g, '').replace('<worldbody>', '<worldbody>' + g.xml);
  const meta = { ...c.race.meta, obstacles: [], track: [[world, 1e4]] };
  return new Lab(mj, { race: { xml, meta }, gears: [c.gears.find((q) => q.world === world)] });
}
const animals = [];
for (const [t, w] of [['lake', 'sand'], ['peak', 'snow'], ['peak', 'ice']]) for (const c of JSON.parse(readFileSync(new URL(`../../web/public/fixtures/rivals-${t}.json`, import.meta.url)))) animals.push([c, w]);
const pad = (s, n) => String(s).padEnd(n);
function straight(c, w, pieces, opt = {}) {
  const g = ground(pieces, w), r = make(c, w, g), T = opt.seconds ?? 40;
  const slope = (x) => { let a = 0; for (const [l, d] of pieces) { const dx = l * Math.cos(d * Math.PI / 180); if (x >= a && x < a + dx) return d; a += dx; } return 0; };
  r.floorZ = (x) => { let a = 0, z = 0; for (const [l, d] of pieces) { const dx = l * Math.cos(d * Math.PI / 180); if (x < a + dx) return z + Math.max(0, x - a) * Math.tan(d * Math.PI / 180); a += dx; z += l * Math.sin(d * Math.PI / 180); } return z; };
  let best = 0;
  while (r.time < T && r.x < g.end - 1) {
    const s = slope(r.x), jump = opt.jumpAt != null && r.x > opt.jumpAt && r.x < opt.jumpAt + 0.6;
    r.update(1 / 60, { throttle: 1, gear: 0, want: -0.8 * r.y / 4, push: (opt.help ?? 0) * Math.max(0, 9.81 * Math.sin(s * Math.PI / 180)), jump });
    best = Math.max(best, r.x);
    if (r.data.qpos[2] < -3) break;
  }
  const out = { ok: r.x >= g.end - 1, t: r.time, falls: r.falls, x: best }; r.dispose(); return out;
}
const show = (o) => pad(o.ok ? `${o.t.toFixed(0)}s f${o.falls}` : `NO x${o.x.toFixed(0)} f${o.falls}`, 12);
if (!only || only === 'bend') { console.log('BEND: follow a winding path (radius); speed, worst sideways miss, falls');
  for (const [c, w] of animals) { let line = pad(c.name, 9) + pad(w, 6);
    for (const R of [1e6, 10, 6, 4]) {
      const r = make(c, w, ground([[200, 0]], w)); let miss = 0, dist = 0, lx = 0, ly = 0, s = 0;
      // quarter turn left, half right, half left... along the arc length s
      const pts = []; { let x = 0, y = 0, a = 0; for (let i = 0; i < 3000; i++) { pts.push([x, y, a]); const L = R * Math.PI / 2, k = R > 1e5 ? 0 : (Math.floor((i * 0.05 / L + 0.5)) % 2 ? -1 : 1) / R; a += k * 0.05; x += Math.cos(a) * 0.05; y += Math.sin(a) * 0.05; } }
      while (r.time < 25) { const x = r.x, y = r.y; while (s < pts.length - 40 && Math.hypot(pts[s + 1][0] - x, pts[s + 1][1] - y) <= Math.hypot(pts[s][0] - x, pts[s][1] - y)) s++;
        const p = pts[s], off = -(x - p[0]) * Math.sin(p[2]) + (y - p[1]) * Math.cos(p[2]); miss = Math.max(miss, Math.abs(off));
        const q = pts[Math.min(pts.length - 1, s + 16)]; r.update(1 / 60, { throttle: 1, gear: 0, want: Math.atan2(q[1] - y, q[0] - x) }); }
      line += pad(`R${R > 1e5 ? 'inf' : R} ${(s * 0.05 / r.time).toFixed(2)}m/s off${miss.toFixed(1)} f${r.falls}`, 26); r.dispose(); }
    console.log(line); } }
if (!only || only === 'hill') { for (const help of [0, 0.7]) { console.log(`HILL: 5 m flat, 8 m up, 3 m flat, 8 m down, 6 m flat; uphill help ${help}`);
  for (const [c, w] of animals) console.log(pad(c.name, 9) + pad(w, 6) + [0, 6, 10, 15, 20, 25].map((d) => pad(`${d}deg`, 6) + show(straight(c, w, [[5, 0], [8, d], [3, 0], [8, -d], [6, 0]], { help }))).join('')); } }
if (!only || only === 'jump') { console.log('GAP: 6 m run-up, hole of this width, jump pressed 0.5 m before; 8 m landing. hump = 1.5 m ramp at 12 degrees first');
  for (const [c, w] of animals) console.log(pad(c.name, 9) + pad(w, 6) + [0.6, 1.0, 1.5].map((h) => pad(`${h}m`, 5) + show(straight(c, w, [[6, 0], [8, 0, h]], { jumpAt: 5.5, seconds: 20 }))).join('') + pad('hump1.5m', 9) + show(straight(c, w, [[5, 0], [1.5, 12], [10, 0, 1.5]], { jumpAt: 6, seconds: 20 })));
  console.log('MOGULS: six bumps of 10 degrees'); for (const [c, w] of animals) console.log(pad(c.name, 9) + pad(w, 6) + show(straight(c, w, [[4, 0], ...Array.from({ length: 6 }, () => [[1.2, 10], [1.2, -10]]).flat(), [5, 0]]))); }
