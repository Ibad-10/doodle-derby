// Full obstacle races with the CPU creatures. Everyone must finish, and obstacles must matter. Run: node tests/race.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mujoco = await loadMujoco();
let bad = 0, hits = 0;
for (const track of ['lake', 'ridge']) for (const c of JSON.parse(readFileSync(new URL(`../web/public/fixtures/rivals-${track}.json`, import.meta.url)))) {
  for (const careful of [false, true]) {
    const r = new Racer(mujoco, c), seen = {}, t0 = performance.now();
    while (r.finishedAt === null && r.time < 60) {
      const gear = Math.max(0, r.gears.findIndex((g) => g.world === r.world));
      for (const e of r.update(1 / 60, careful ? r.autopilot(1 / 60) : { throttle: 1, gear })) if (e.type === 'hit') { seen[e.kind] = (seen[e.kind] || 0) + 1; hits++; }
    }
    if (r.finishedAt === null) bad++;
    console.log(r.finishedAt === null ? 'STUCK' : 'ok   ', track.padEnd(5), c.name.padEnd(8), careful ? 'autopilot' : 'blind    ', `${r.time.toFixed(1)}s x=${r.x.toFixed(1)} falls ${r.falls}`, JSON.stringify(seen), `${((performance.now() - t0) / r.k).toFixed(3)} ms/step`);
    r.dispose();
  }
}
if (!hits) { bad++; console.log('FAIL obstacles never touch anyone'); }
process.exit(bad ? 1 : 0);
