import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PCFShadowMap, PerspectiveCamera } from 'three'
import { COURSES, road } from '../course/course.js'
import { mix } from '../course/mix.js'
import { Scene } from '../course/scene'
import { follow } from '../course/scene/follow'
import type { World as Landscape } from '../../../shared/worlds'

type View = { world: Landscape; still: boolean; finish?: boolean; seed?: number }

function Camera({ world, still, finish, seed }: View) {
  const route = useMemo(() => road(seed == null ? COURSES[world] : mix(world,seed)), [world,seed])
  const scenery = useMemo(() => finish ? {...route,obstacles:[]} : route, [route,finish]) // nothing may hang in front of the podium
  const time = useRef(0)
  useFrame(({camera,size,gl},dt) => {
    if (!(camera instanceof PerspectiveCamera)) return
    if (!still) time.current += Math.min(.1,dt)
    const portrait = size.width < size.height
    const s = finish ? route.length-9 : (world==='desert'?62:31) + 2*Math.sin(time.current*.36)
    const {eye,target,fov} = follow(route,s,portrait,finish?0:.05*Math.sin(time.current*.5),-1)
    camera.position.set(...eye)
    camera.lookAt(target[0],target[1]+(finish?1.3:1.65),target[2])
    camera.fov = fov
    camera.updateProjectionMatrix()
    const peak = Math.max(Number(gl.domElement.dataset.triangles)||0,gl.info.render.triangles)
    if (peak && gl.domElement.dataset.triangles!==String(peak)) gl.domElement.dataset.triangles = String(peak)
  },-1)
  return <Scene road={scenery} time={time} racers={[]} quality={Math.min(innerWidth,innerHeight)<600?'low':'auto'}/>
}

export default function World(props: View) {
  return <div className="stage-world" aria-hidden>
    <Canvas dpr={[1,1.35]} shadows={{type:PCFShadowMap}} frameloop={props.still?'demand':'always'}>
      <Camera {...props}/>
    </Canvas>
  </div>
}
