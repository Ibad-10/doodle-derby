// Synthetic check of the legless (chain) path: a straight clay tube on the snake racer should fit with low stretch.
import fs from 'node:fs'
import * as THREE from 'three'
import load from '@mujoco/mujoco'
import { Racer } from '../../reference/sim.js'
import { fitClaySkin } from '../../clay-skin.js'

const mj = await load({ locateFile: () => new URL('../node_modules/@mujoco/mujoco/mujoco.wasm', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') })
const rivals = JSON.parse(fs.readFileSync(new URL('../../reference/rivals-lake.json', import.meta.url)))
const racer = new Racer(mj, rivals.find((r) => r.id.includes('snake')))
const tube = new THREE.CapsuleGeometry(0.15, 1.6, 8, 24, 80).rotateZ(Math.PI / 2) // long axis along x, like SF3D output
const root = new THREE.Group().add(new THREE.Mesh(tube, new THREE.MeshStandardMaterial()))
const { skin, report } = fitClaySkin(root, racer)
console.log(skin ? 'FIT' : 'NULL', report.reason, JSON.stringify(report.metrics))
