import { Box3, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three'
import type { DoodleSkin } from '../doodle-skin'

// A single temporary studio for a whole cast. Crop to the silhouette, not the rig:
// the penguin's head and the snake's tail are well outside their physics bodies.
export function studio() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  const scene = new Scene()
  const key = new DirectionalLight(0xfff3d8, 2.35)
  const rim = new DirectionalLight(0xe0f4ff, 2.6)
  scene.add(key, rim, new HemisphereLight(0xfffbf2, 0xffddcb, 1.85))
  const camera = new OrthographicCamera(-1,1,1,-1,.01,80)
  camera.up.set(0,0,1)
  const bounds = new Box3(), center = new Vector3()
  const scratch = document.createElement('canvas').getContext('2d', { willReadFrequently:true })!
  function take(skin: Pick<DoodleSkin,'object3D'|'update'>, size: number, angle = .88) {
    const obj = skin.object3D
    scene.add(obj)
    skin.update()
    obj.updateMatrixWorld(true)
    bounds.setFromObject(obj,true).getCenter(center)
    camera.zoom = 1.98 / bounds.getSize(new Vector3()).length()
    camera.updateProjectionMatrix()
    camera.position.set(12*Math.sin(angle),-12*Math.cos(angle),2.7).add(center)
    camera.lookAt(center)
    key.position.copy(camera.position).add(new Vector3(-4,-4,12))
    rim.position.set(-camera.position.x, -camera.position.y, 8)
    const n = Math.ceil(size * 1.6)
    if (renderer.domElement.width !== n) {
      renderer.setSize(n,n,false)
      scratch.canvas.width = scratch.canvas.height = n
    }
    renderer.render(scene,camera)
    scene.remove(obj)
    scratch.clearRect(0,0,n,n)
    scratch.drawImage(renderer.domElement,0,0)
    const pixels = scratch.getImageData(0,0,n,n).data
    let left=n, right=0, top=n, bottom=0
    for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
      if (pixels[(y*n+x)*4+3] < 8) continue
      left=Math.min(left,x); right=Math.max(right,x)
      top=Math.min(top,y); bottom=Math.max(bottom,y)
    }
    if (right<left) throw Error('Empty portrait')
    const w=right+1-left, h=bottom+1-top, scale=(size-4)/Math.max(w,h)
    const canvas = document.createElement('canvas')
    canvas.width=canvas.height=size
    canvas.getContext('2d')!.drawImage(scratch.canvas,left,top,w,h,(size-w*scale)/2,(size-h*scale)/2,w*scale,h*scale)
    return { canvas, triangles:renderer.info.render.triangles, aspect:w/h }
  }
  return { take, dispose() { renderer.dispose(); renderer.forceContextLoss() } }
}
