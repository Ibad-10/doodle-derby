// Does a "broken" reset in Racer.checkFall ever send a racer backwards? standUp(this.lastX || 0) uses
// the last stand-up spot, which is the start line until the first fall.
// Runs every CPU rival over both tracks, blind (throttle 1) and with autopilot, and with snowball pushes.
// Run from this folder: node teleport_probe.mjs
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mj = await loadMujoco();
let jumps = 0;
for (const track of ['lake', 'ridge']) for (const c of JSON.parse(readFileSync(new URL(`../web/public/fixtures/rivals-${track}.json`, import.meta.url)))) {
  for (const mode of ['blind', 'auto', 'pushed']) {
    const r = new Racer(mj, c);
    let last = 0, worst = 0, broken = 0;
    while (r.finishedAt === null && r.time < 90) {
      const ctl = mode === 'auto' ? r.autopilot(1 / 60) : { throttle: 1, gear: Math.max(0, r.gears.findIndex((g) => g.world === r.world)), jump: mode === 'pushed' && r.k % 400 < 5 };
      if (mode === 'pushed' && r.k % 1500 === 0 && r.k) r.push(-1.8, 0.45, 1.5);
      r.update(1 / 60, ctl);
      const back = last - r.x;
      if (back > 0.8) { broken++; worst = Math.max(worst, back); }
      last = r.x;
    }
    if (broken) jumps++;
    console.log(track.padEnd(5), c.name.padEnd(8), mode.padEnd(6), `finish ${r.finishedAt === null ? 'none' : r.finishedAt.toFixed(1) + 's'}`, `falls ${r.falls}`, broken ? `BACKWARD JUMPS ${broken}, worst ${worst.toFixed(1)} m` : '');
    r.dispose();
  }
}
console.log(jumps ? `${jumps} runs had backward jumps` : 'no backward jumps');
