// Full obstacle races with the CPU creatures. Everyone must finish, and obstacles must matter. Run: node tests/race.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mujoco = await loadMujoco();
let bad = 0, hits = 0;
for (const track of ['lake', 'ridge', 'peak', 'village', 'garden', 'party']) for (const c of JSON.parse(readFileSync(new URL(`../web/public/fixtures/rivals-${track}.json`, import.meta.url)))) {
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
// A wrong gear may be slow but must never trap anyone. stuck.json is a real car that once stood on the ice for 44 seconds.
const load = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)));
for (const c of [...load('./stuck.json'), ...load('../web/public/fixtures/rivals-lake.json'), ...load('../web/public/fixtures/rivals-ridge.json')]) {
  for (let gear = 0; gear < c.gears.length; gear++) {
    const r = new Racer(mujoco, c); let mark = 0, still = 0, worst = 0;
    while (r.finishedAt === null && r.time < 90) {
      r.update(1 / 60, { throttle: 1, gear });
      if (r.x > mark + 0.3) { mark = r.x; still = 0; } else worst = Math.max(worst, (still += 1 / 60));
    }
    const ok = r.finishedAt !== null && worst < 12; if (!ok) bad++;
    console.log(ok ? 'ok   ' : 'STUCK', 'only gear', gear + 1, c.name, `${r.time.toFixed(0)}s longest stall ${worst.toFixed(0)}s`);
    r.dispose();
  }
}
if (!hits) { bad++; console.log('FAIL obstacles never touch anyone'); }
process.exit(bad ? 1 : 0);
