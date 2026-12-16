// Is holding Space (jump every 1.1 s) faster than running? Same right-gear driving, with and without Space held.
// Run from this folder: node jump_probe.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mj = await loadMujoco();
function race(c, jump) {
  const r = new Racer(mj, c);
  while (r.finishedAt === null && r.time < 90) r.update(1 / 60, { throttle: 1, gear: Math.max(0, r.gears.findIndex((g) => g.world === r.world)), jump });
  const out = [r.finishedAt, r.falls]; r.dispose(); return out;
}
for (const track of ['lake', 'ridge']) for (const c of JSON.parse(readFileSync(new URL(`../web/public/fixtures/rivals-${track}.json`, import.meta.url)))) {
  const [a, fa] = race(c, false), [b, fb] = race(c, true);
  console.log(track.padEnd(5), c.name.padEnd(8), `run ${a?.toFixed(1)}s (${fa} falls)`.padEnd(22), `hold Space ${b?.toFixed(1)}s (${fb} falls)`.padEnd(28), a && b ? `${(100 * (a - b) / a).toFixed(0)}% faster` : '');
}
