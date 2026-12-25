// The obstacles exactly as the physics has them, as plain shapes. For race.html?shapes, and to check the finished models against.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { pose, type Part, type Road } from './course.js'

const TINT: Record<Part['role'], string> = { solid: '#e8485c', launch: '#19b7a5', splash: '#4cc7ea', show: '#fff2cf' }
const way = new T.Vector3(), spot = new T.Vector3()
function shape({ shape, size: [a, b, c] }: Part) {
  if (shape === 'sphere') return new T.SphereGeometry(a, 20, 14)
  if (shape === 'box') return new T.BoxGeometry(a * 2, b * 2, c * 2)
  return (shape === 'capsule' ? new T.CapsuleGeometry(a, b * 2, 4, 12) : new T.CylinderGeometry(a, a, b * 2, 16)).rotateX(Math.PI / 2)
}
export function Shapes({ road, time }: { road: Road; time: { current: number } }) {
  const group = useRef<T.Group>(null!)
  const parts = useMemo(() => {
    const paint = Object.fromEntries(Object.entries(TINT).map(([role, color]) => [role, new T.MeshLambertMaterial({ color, transparent: role === 'splash', opacity: role === 'splash' ? 0.7 : 1 })]))
    return road.obstacles.map((o) => o.parts.map((p) => {
      const mesh = new T.Mesh(shape(p), paint[p.role])
      mesh.castShadow = p.role !== 'splash'
      mesh.receiveShadow = true
      return mesh
    }))
  }, [road])
  useEffect(() => {
    const all = parts.flat()
    group.current.add(...all)
    return () => { for (const m of all) { m.removeFromParent(); m.geometry.dispose(); (m.material as T.Material).dispose() } }
  }, [parts])
  useFrame(({ camera }) => {
    camera.getWorldDirection(way)
    road.obstacles.forEach((o, i) => pose(o, time.current).forEach(({ position, quaternion: [w, x, y, z] }, j) => {
      const part = parts[i][j]
      part.position.fromArray(position)
      part.quaternion.set(x, y, z, w)
      // Once it is nearer than the runner it can only be in the way.
      part.visible = spot.set(position[0], position[2], -position[1]).sub(camera.position).dot(way) > 4
    }))
  })
  return <group ref={group} />
}
