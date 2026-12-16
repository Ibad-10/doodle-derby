// A creature whose best gear barely moves: does the race ever end? Race.tsx only ends on player.finishedAt.
// Uses a real parity creature with its gait amplitude scaled down (a weak trained gait).
// Run from this folder: node stuck_probe.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mj = await loadMujoco();
const base = JSON.parse(readFileSync(new URL('../web/public/fixtures/rivals-lake.json', import.meta.url)))[0];
for (const scale of [0, 0.15]) {
  const c = structuredClone(base);
  c.gears.forEach((g) => (g.gait.amp = g.gait.amp.map((a) => a * scale)));
  const r = new Racer(mj, c);
  while (r.finishedAt === null && r.time < 300) r.update(1 / 60, { throttle: 1, gear: Math.max(0, r.gears.findIndex((g) => g.world === r.world)) });
  console.log(`amp x${scale}: after ${r.time.toFixed(0)} s of full throttle x=${r.x.toFixed(2)} of ${r.finishX} m, finished=${r.finishedAt !== null}`);
  r.dispose();
}
