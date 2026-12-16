// Racers must face where they run and stay on their feet. Run: node tests/heading.mjs [track]
import { readFileSync } from 'node:fs';
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js';
import { Racer } from '../web/src/sim.js';
const mujoco = await loadMujoco(), deg = 180 / Math.PI;
let bad = 0;
for (const track of process.argv[2] ? [process.argv[2]] : ['lake', 'ridge', 'peak', 'village', 'garden', 'party'])
  for (const c of JSON.parse(readFileSync(new URL(`../web/public/fixtures/rivals-${track}.json`, import.meta.url)))) {
    const r = new Racer(mujoco, c); r.meta.obstacles = [];
    for (const g of c.gears) {
      const yaw = [], pitch = []; r.reset?.();
      
      for (let k = 0; k < 3000 && r.finishedAt === null; k++) {
        r.step({ throttle: 1, gear: c.gears.findIndex((x) => x.world === r.world) });
        if (r.world !== g.world) continue;
        const R = r.data.xmat; yaw.push(Math.abs(Math.atan2(R[12], R[9])) * deg); pitch.push(Math.abs(Math.asin(Math.max(-1, Math.min(1, R[15])))) * deg);
      }
      yaw.sort((a, b) => a - b); pitch.sort((a, b) => a - b);
      const q = (a) => a[Math.floor(a.length * 0.9)] ?? 0, ok = q(yaw) < 35 && q(pitch) < 45; if (!ok) bad++;
      console.log(ok ? 'ok  ' : 'FAIL', track.padEnd(8), c.name.padEnd(8), g.world.padEnd(6), g.label.padEnd(9), 'turned away', q(yaw).toFixed(0), 'tilt', q(pitch).toFixed(0), 'falls', r.falls);
      if (!r.reset) break;
    }
    r.dispose();
  }
process.exit(bad ? 1 : 0);
