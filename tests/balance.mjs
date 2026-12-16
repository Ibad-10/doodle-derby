// Race every body shape on every track; several skill levels each. Run: node tests/balance.mjs creatures.json
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mujoco = await loadMujoco(), board = {};
for (const c of JSON.parse(readFileSync(process.argv[2]))) {
  const times = [], hits = [];
  for (const skill of [0, 0.4, 0.7, 1]) {
    const r = new Racer(mujoco, c); let h = 0;
    while (r.finishedAt === null && r.time < 90) for (const e of r.update(1 / 60, r.autopilot(1 / 60, skill))) h += e.type === 'hit';
    times.push(r.time); hits.push(h); r.dispose();
  }
  (board[c.track] ||= []).push([c.name, times.reduce((a, b) => a + b) / times.length, Math.min(...times), hits.reduce((a, b) => a + b) / hits.length]);
}
for (const [t, rows] of Object.entries(board)) {
  console.log(t);
  for (const [n, mean, best, h] of rows.sort((a, b) => a[1] - b[1])) console.log('  ', n.padEnd(12), `mean ${mean.toFixed(1)}s  best ${best.toFixed(1)}s  hits ${h.toFixed(1)}`);
}
