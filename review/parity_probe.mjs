// Isolates why browser distances differ from training: plays each parity gait
// (a) through Racer.step at throttle 1 (what the race does), and
// (b) with a control law copied from server/sim.py rollout(): amp ramp over 0.4 s, fixed frequency, no throttle lag.
// Run from this folder: node parity_probe.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mj = await loadMujoco();
const cases = JSON.parse(readFileSync(new URL('../tests/parity.json', import.meta.url)));
for (const c of cases) {
  const a = new Racer(mj, c);
  for (let i = 0; i < 800; i++) a.step({ throttle: 1, gear: 0 });
  const b = new Racer(mj, c), g = c.gears[0].gait, { dt, ctrl_every } = b.meta;
  let fellAt = null;
  for (let k = 0; k < 800; k++) {
    const t = k * dt;
    if (k % ctrl_every === 0) {
      const ramp = Math.min(1, t / 0.4);
      for (let i = 0; i < g.amp.length; i++) b.data.ctrl[i] = g.offset[i] + ramp * g.amp[i] * Math.sin(2 * Math.PI * g.freq * t + g.phase[i]);
      b.assist();
    }
    mj.mj_step(b.model, b.data);
    if (b.meta.legs && b.data.xmat[9 + 8] < 0.45) { fellAt = t; break; }
  }
  console.log(c.name.padEnd(20), 'python', String(c.expect).padEnd(6), 'race-step', a.x.toFixed(2).padEnd(6), 'falls', a.falls, '| python-law', b.data.qpos[0].toFixed(2), fellAt === null ? '' : `fell ${fellAt.toFixed(2)}s`);
  a.dispose(); b.dispose();
}
