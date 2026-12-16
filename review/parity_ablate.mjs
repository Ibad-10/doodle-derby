// Which part of Racer's control law causes the drift from training? Toggles one piece at a time.
// Run from this folder: node parity_ablate.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mj = await loadMujoco();
const cases = JSON.parse(readFileSync(new URL('../tests/parity.json', import.meta.url)));
const TAU = 2 * Math.PI;
function run(c, { freqLag, blend, throttleRamp }) {
  const r = new Racer(mj, c), g = c.gears[0].gait, { dt, ctrl_every } = r.meta;
  let throttle = throttleRamp ? 0 : 1, phase = 0;
  const amp = g.amp.map(() => 0);
  for (let k = 0; k < 800; k++) {
    throttle += Math.max(-dt * 4, Math.min(dt * 2.5, 1 - throttle));
    if (k % ctrl_every === 0) {
      const h = dt * ctrl_every, mix = 1 - Math.exp(-h / 0.08), t = k * dt;
      for (let i = 0; i < g.amp.length; i++) {
        amp[i] = blend ? amp[i] + (g.amp[i] - amp[i]) * mix : g.amp[i] * (throttleRamp ? 1 : Math.min(1, t / 0.4));
        r.data.ctrl[i] = g.offset[i] + throttle * amp[i] * Math.sin(phase + g.phase[i]);
      }
      phase = (phase + TAU * g.freq * (freqLag ? 0.5 + 0.5 * throttle : 1) * h) % TAU;
      r.assist();
    }
    mj.mj_step(r.model, r.data);
  }
  const x = r.x; r.dispose(); return x.toFixed(2);
}
for (const c of cases) {
  console.log(c.name.padEnd(20), 'python', String(c.expect).padEnd(6),
    'all', run(c, { freqLag: 1, blend: 1, throttleRamp: 1 }).padEnd(6),
    'no-freq-lag', run(c, { freqLag: 0, blend: 1, throttleRamp: 1 }).padEnd(6),
    'no-blend', run(c, { freqLag: 1, blend: 0, throttleRamp: 1 }).padEnd(6),
    'python-ramp', run(c, { freqLag: 0, blend: 0, throttleRamp: 0 }));
}
