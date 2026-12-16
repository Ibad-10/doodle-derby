// The browser must move a creature the way Modal trained it. Run: node tests/parity.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mujoco = await loadMujoco();
let bad = 0;
for (const c of JSON.parse(readFileSync(new URL('./parity.json', import.meta.url)))) {
  const r = new Racer(mujoco, c), t0 = performance.now();
  for (let i = 0; i < 800; i++) r.step({ throttle: 1, gear: 0 });
  const ok = Math.abs(r.x / c.expect - 1) < 0.05; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', c.name.padEnd(16), 'python', c.expect, 'browser', r.x.toFixed(2), 'falls', r.falls, `${((performance.now() - t0) / 800).toFixed(3)} ms/step`);
  r.dispose();
}
process.exit(bad ? 1 : 0);
