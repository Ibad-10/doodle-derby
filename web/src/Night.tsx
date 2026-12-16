import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Racer } from './sim.js'

type Stamp = 'cabin' | 'fans' | 'glow'
type Point = [number, number, number, number]
function paint(kind: Stamp) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')!
  if (kind === 'glow') {
    const light = g.createRadialGradient(128, 128, 1, 128, 128, 125)
    light.addColorStop(0, '#ffffde')
    light.addColorStop(0.13, '#ffed94')
    light.addColorStop(0.23, '#ffb84e9a')
    light.addColorStop(0.55, '#ff951947')
    light.addColorStop(1, '#ff792100')
    g.fillStyle = light
    g.fillRect(0, 0, 256, 256)
  } else if (kind === 'cabin') {
    g.fillStyle = '#692f28'
    g.fillRect(34, 109, 190, 145)
    g.fillRect(172, 41, 29, 85)
    g.fillStyle = '#994830'
    for (let i = 0; i < 9; i++) g.fillRect(36, 108 + i * 16, 186, 13)
    g.fillStyle = '#8e3730'
    g.beginPath()
    g.moveTo(0, 125)
    g.lineTo(128, 12)
    g.lineTo(256, 125)
    g.fill()
    g.lineWidth = 21
    g.lineJoin = g.lineCap = 'round'
    g.strokeStyle = '#d2e9ff'
    g.beginPath()
    g.moveTo(13, 120)
    g.lineTo(128, 18)
    g.lineTo(243, 120)
    g.stroke()
    g.fillStyle = '#402234'
    g.fillRect(103, 175, 48, 81)
    for (const [x, y] of [
      [52, 151],
      [166, 151],
      [108, 74],
    ]) {
      g.fillStyle = '#ffde7b'
      g.shadowColor = '#ff961b'
      g.shadowBlur = 32
      g.fillRect(x, y, 37, 44)
      g.shadowBlur = 0
      g.fillStyle = '#803b2a'
      g.fillRect(x + 17, y, 4, 44)
      g.fillRect(x, y + 19, 37, 4)
    }
  } else {
    for (const [x, color] of [
      [66, '#f7b260'],
      [184, '#fffaf1'],
    ] as const) {
      g.fillStyle = color
      for (const s of [-1, 1]) {
        g.beginPath()
        g.ellipse(x + s * 31, 86, 17, x === 66 ? 36 : 70, s * 0.23, 0, 7)
        g.fill()
      }
      g.beginPath()
      g.roundRect(x - 56, 77, 112, 173, 53)
      g.fill()
      g.fillStyle = '#20273b'
      for (const s of [-1, 1]) {
        g.beginPath()
        g.arc(x + 22 * s, 122, 7, 0, 7)
        g.fill()
      }
      g.beginPath()
      g.arc(x, 139, 8, 0, Math.PI)
      g.fill()
      g.fillStyle = x === 66 ? '#b51c33' : '#168363'
      g.fillRect(x - 57, 166, 114, 24)
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
function Cutouts({ kind, points }: { kind: Stamp; points: Point[] }) {
  const map = useMemo(() => paint(kind), [kind])
  useEffect(() => () => map.dispose(), [map])
  const batch = useRef<T.InstancedMesh>(null!)
  const obj = useMemo(() => new T.Object3D(), [])
  const bounce = kind === 'fans' && !matchMedia('(prefers-reduced-motion:reduce)').matches
  useFrame(({ camera, clock }) => {
    points.forEach(([x, y, z, scale], i) => {
      obj.rotation.set(Math.PI / 2, 0, Math.atan2(camera.position.x - x, camera.position.z + y), 'ZXY')
      obj.position.set(x, y, z + (bounce ? 0.07 * Math.sin(i + clock.elapsedTime * 8) : 0))
      const distance = Math.hypot(camera.position.x - x, camera.position.z + y)
      obj.scale.setScalar(scale * (kind === 'glow' ? T.MathUtils.smoothstep(distance, 2.7, 6) : 1))
      obj.updateMatrix()
      batch.current.setMatrixAt(i, obj.matrix)
    })
    batch.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={batch} args={[undefined, undefined, points.length]} frustumCulled={false}>
      <planeGeometry />
      <meshBasicMaterial
        map={map}
        side={T.DoubleSide}
        transparent
        depthWrite={kind !== 'glow'}
        alphaTest={kind === 'glow' ? 0 : 0.4}
        blending={kind === 'glow' ? T.AdditiveBlending : T.NormalBlending}
      />
    </instancedMesh>
  )
}
export function Night({ r, exhibition }: { r: Racer; exhibition:boolean }) {
  const key = useRef<T.DirectionalLight>(null!)
  const target = useMemo(() => new T.Object3D(), [])
  const { cabins, fans, lights, wires } = useMemo(() => {
    const cabins: Point[] = [],
      fans: Point[] = [],
      lights: Point[] = [],
      wires: number[] = []
    for (const side of [-1, 1]) {
      for (let i = -8; i < r.finishX + 14; i++) {
        if (i % 5 === 0) lights.push([i, side<0?-5.35:4.35, 1.52, 1.22])
        if (i % 7 === 3) cabins.push([i + 1, side * 6.6, 1.42, 3.36])
        if (i % 3 === 1) fans.push([i, side * 4.2, 0.59, 1.02])
      }
    }
    const height=exhibition?5.8:3.45
    for (let x = -5; x < r.finishX; x += 9) {
      for (let j = 0; j <= 16; j++) {
        const y = j * 0.56 - 4.48,
          z = height + y * y * 0.055
        lights.push([x, y, z, 0.73])
        if (j > 0) wires.push(x, y - 0.56, height + (y - 0.56) ** 2 * 0.055, x, y, z)
      }
      for (const side of [-1, 1]) wires.push(x, side * 4.48, height+1.1, x, side * 4.48, 0)
    }
    return { cabins, fans, lights, wires: new Float32Array(wires) }
  }, [r,exhibition])
  useFrame(() => {
    key.current.position.x = r.x - 4
    target.position.x = r.x
  })
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={key}
        castShadow
        target={target}
        position={[-4, -5, 9]}
        intensity={2.65}
        color="#ffe7bf"
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00025}
        shadow-normalBias={0.018}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-bottom={-8}
        shadow-camera-top={8}
      />
      <directionalLight position={[4, 3, 1]} intensity={2.6} color="#7bbaff" />
      <hemisphereLight intensity={0.94} color="#bacfff" groundColor="#7d4963" />
      <Cutouts kind="glow" points={lights} />
      <Cutouts kind="cabin" points={cabins} />
      <Cutouts kind="fans" points={fans} />
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[wires, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#172636" />
      </lineSegments>
    </>
  )
}
