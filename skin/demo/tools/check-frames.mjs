// Sanity check of the MuJoCo -> three.js body transform used by clay-skin.js
import fs from 'node:fs'
import * as THREE from 'three'
import load from '@mujoco/mujoco'
import { Racer } from '../../reference/sim.js'

const mj = await load({ locateFile: () => new URL('../node_modules/@mujoco/mujoco/mujoco.wasm', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') })
const c = JSON.parse(fs.readFileSync(new URL('../../reference/rivals-lake.json', import.meta.url)))[0]
const r = new Racer(mj, c)
const d = r.data, m = r.model
for (let i = 7; i < m.nq; i++) d.qpos[i] = 0.3 * Math.sin(i)
d.qpos[3] = Math.cos(0.2); d.qpos[5] = Math.sin(0.2)
mj.mj_kinematics(m, d)
const bm = (b) => new THREE.Matrix4().compose(new THREE.Vector3(d.xpos[3 * b], d.xpos[3 * b + 2], -d.xpos[3 * b + 1]),
  new THREE.Quaternion(d.xquat[4 * b + 1], d.xquat[4 * b + 3], -d.xquat[4 * b + 2], d.xquat[4 * b]), new THREE.Vector3(1, 1, 1))
let worst = 0
for (let b = 2; b < m.nbody; b++) {
  const p = m.body_parentid[b], lp = m.body_pos
  const local = new THREE.Vector3(lp[3 * b], lp[3 * b + 2], -lp[3 * b + 1])
  const got = local.applyMatrix4(bm(p)), want = new THREE.Vector3(d.xpos[3 * b], d.xpos[3 * b + 2], -d.xpos[3 * b + 1])
  worst = Math.max(worst, got.distanceTo(want))
}
console.log('max child-position error', worst)
