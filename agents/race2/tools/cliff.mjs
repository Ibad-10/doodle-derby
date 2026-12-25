// How near the canyon walls of the scenery (scene/land.ts) come to the road: node cliff.mjs
import { COURSES, road } from '../../../web/src/course/course.js'
import { mix } from '../../../web/src/course/mix.js'
import { readFileSync } from 'node:fs'
console.log(readFileSync(new URL('../../../web/src/course/scene/land.ts', import.meta.url), 'utf8').split('\n').slice(78, 118).join('\n'))
for (const c of [COURSES.desert, mix('desert', 7), mix('desert', 3), mix('desert', 11)]) { const r = road(c), P = r.points, xs = P.map((p) => p.yaw * 57.3); console.log(c.seed ?? 'hand', 'turns from', Math.min(...xs).toFixed(0), 'to', Math.max(...xs).toFixed(0), 'end', P.at(-1).yaw * 57.3 | 0) }
