import { makeDoodleSkin } from '../doodle-skin.js'
import { Box3, Group, Vector3 } from 'three'
import stride from './stride.json'

// Reuse the recorded two-foot rig. The skin only reads transforms, so a
// visitor never has to download MuJoCo, upload ink or wait for training.
export async function inflate(doodle: string) {
  const rig = structuredClone(stride)
  const skin = await makeDoodleSkin(doodle, {legs:2}, rig, ['#ea515c','#ffce46'])
  if (!skin) return
  const root=new Group(), body=new Group()
  root.name='visitor'
  root.add(body)
  body.rotation.x=-Math.PI/2
  body.add(skin.object3D)
  const size=new Box3().setFromObject(root,true).getSize(new Vector3())
  const scale=1.45/Math.max(size.x,size.y,size.z)
  const height=size.y*scale
  function walk(seconds:number,yaw:number) {
    const phase=seconds*18, i=Math.floor(phase)%rig.frames.length, u=phase%1
    const a=rig.frames[i], b=rig.frames[(i+1)%rig.frames.length]
    const {xpos,xquat}=rig.data
    for(let k=3;k<xpos.length;k++) {
      const origin=k%3===2?0:3+k%3
      xpos[k]=(a.xpos[k]-a.xpos[origin])*(1-u)+(b.xpos[k]-b.xpos[origin])*u
    }
    for(let k=4;k<xquat.length;k++) xquat[k]=a.xquat[k]*(1-u)+b.xquat[k]*u
    root.rotation.set(.09*Math.sin(phase*Math.PI/4),yaw,0,'YXZ')
    skin!.update()
  }
  return {root,walk,scale,height,dispose:skin.dispose}
}
export type Visitor = NonNullable<Awaited<ReturnType<typeof inflate>>>
