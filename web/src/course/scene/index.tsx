import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Road } from '../course.js'
import { dispose, half } from './clay'
import { crossing, festival } from './festival'
import { pace, type Level } from './follow'
import { hazards } from './hazards'
import { land } from './land'
import { daylight } from './light'
import { toysReady, type Library } from './models'
import { locate } from './place'
import { rig } from './rig'
import { deck } from './road'
import { trails, type Runner } from './trails'

export { painted } from './paint'

export type Quality = Level | 'low' | 'medium' | 'high' | 'auto'
type Props = {
  road: Road
  time: number | { current: number }
  racers: readonly Runner[]
  quality: Quality
  cheer?: number
}

function build(r: Road, level: Level, tick = crossing(r.length), models?: Library) {
  const snow = r.course.id === 'mountain'
  const root = new T.Group(), world = new T.Group()
  world.rotation.x = -half
  const lights = daylight(snow, level, r.course.id)
  const mat = lights.finish()
  const { road, edges, trim } = deck(r, snow, lights.finish(false), !level)
  const hills = land(r, snow, level, mat, models)
  const obstacles = models ? rig(r, lights.finish, level, models) : hazards(r, lights.finish, level)
  const fans = festival(r, snow, mat, level, models)
  const fx = trails(r, snow, level, mat)
  root.add(world, lights.sky, lights.fill, lights.light, lights.light.target)
  world.add(road, new T.Mesh(edges, mat), hills.group, obstacles.group, fans.group, fx.group)
  const focus = new T.Vector3(), direction = new T.Vector3()
  // Make every moving part now, whichever moment it first shows, not in the middle of a race.
  if (models) for (let t = 0; t < 6; t += .4) obstacles.update(t, focus, direction, fx.contact, undefined, true, true)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  function update(camera: T.Camera, time: number, racers: readonly Runner[], cheer = 0) {
    const eye = camera.position
    camera.getWorldDirection(direction)
    direction.y = 0
    direction.normalize()
    focus.copy(eye).addScaledVector(direction, 9)
    focus.y -= 4
    lights.update(eye, focus)
    const lead = fx.update(racers, time, reduced.matches, eye, cheer)
    const view = locate(r, eye.x, -eye.z).s
    trim(view)
    hills.update(view, fx.contact, camera)
    obstacles.update(time, eye, direction, fx.contact, reduced.matches ? undefined : fx.impact, reduced.matches)
    fans.update(Number.isFinite(lead) ? lead : view, time, fx.contact, tick(lead, time), cheer, reduced.matches, view, camera)
  }
  return { root, update, get ready() { return road.userData.ready } }
}

// Mount beside the race's z-up group, directly under Canvas (shadows: PCFShadowMap).
export function Scene({ road, time, racers, quality, cheer }: Props) {
  const [automatic, setAutomatic] = useState<Level>(2)
  const frame = useMemo(pace, [quality])
  const level = typeof quality === 'number' ? quality :
    { low: 0, medium: 1, high: 2, auto: automatic }[quality] as Level
  const tick = useMemo(() => crossing(road.length), [road])
  const id = road.course.id
  const [loaded, setLoaded] = useState<{ id: string; models?: Library }>()
  useEffect(() => {
    let active = true
    void toysReady(id).then(models => { if (active) setLoaded({ id, models }) })
    return () => { active = false }
  }, [id])
  const models = loaded?.id === id ? loaded.models : undefined
  const scene = useMemo(() => build(road, level, tick, models), [road, level, tick, models])
  useEffect(() => () => dispose(scene.root), [scene])
  useFrame(({ camera }, dt) => {
    scene.update(camera, typeof time === 'number' ? time : time.current, racers, cheer)
    if (quality === 'auto') {
      const next = frame(dt * 1000, level)
      if (next !== level) setAutomatic(next)
    }
  })
  return <primitive object={scene.root} />
}

export default Scene
