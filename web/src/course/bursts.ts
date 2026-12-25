// Little clay balls that fly up from hits, landings and launches. One fixed pool and one draw call for the whole race; nothing is made while racing.
import * as T from 'three'
import type { Road, Surface } from './course.js'
import { dyes } from './scene/paint'

const COLOURS: Record<Surface | 'water' | 'gold' | 'party', string[]> = {
  sand: ['#ffd08a', '#fff0c9', '#e79a4e'], mud: ['#9c5638', '#c27a50', '#7b3f2c'], snow: ['#ffffff', '#dff2ff', '#c3e2fa'], ice: ['#d9f7ff', '#8ddcf8', '#ffffff'],
  grass: ['#9ad45a', '#6cb23c', '#d8ef9c'], jelly: ['#ff8d86', '#ffc0bb', '#e8415f'], water: ['#7fe3f2', '#c9fbff', '#2fb4cf'],
  gold: ['#ffce46', '#fff5db', '#ff9d2e'], party: ['#ffce46', '#ee3f56', '#19b7a5', '#fff5db', '#8f7bf0'],
}
export type Colour = keyof typeof COLOURS | number // a number is a paint bucket
type Shape = { n: number; out: number; up: number; size: number; life: number }
const SHAPES = {
  hit: { n: 26, out: 3.1, up: 3.6, size: 0.17, life: 0.85 }, land: { n: 16, out: 2.7, up: 1, size: 0.2, life: 0.55 }, jump: { n: 8, out: 1.3, up: 1, size: 0.13, life: 0.45 },
  launch: { n: 34, out: 2.6, up: 6, size: 0.17, life: 1.1 }, ball: { n: 18, out: 2.3, up: 2.6, size: 0.13, life: 0.6 }, trail: { n: 1, out: 0.4, up: 0.7, size: 0.13, life: 0.5 },
  party: { n: 46, out: 3.4, up: 7, size: 0.13, life: 1.7 },
} satisfies Record<string, Shape>
export type Burst = keyof typeof SHAPES

export function makeBursts(road: Road, most = 320) {
  const place = new Float32Array(most * 3), tint = new Float32Array(most * 3), size = new Float32Array(most)
  const speed = new Float32Array(most * 3), left = new Float32Array(most), whole = new Float32Array(most).fill(1), big = new Float32Array(most), ground = new Float32Array(most)
  const geometry = new T.BufferGeometry(), palette = Object.fromEntries(Object.entries(COLOURS).map(([k, list]) => [k, list.map((c) => new T.Color(c))])) as Record<string, T.Color[]>
  const attributes = [['position', place, 3], ['tint', tint, 3], ['size', size, 1]] as const
  for (const [name, list, n] of attributes) geometry.setAttribute(name, new T.BufferAttribute(list, n).setUsage(T.DynamicDrawUsage))
  const material = new T.ShaderMaterial({
    uniforms: { scale: { value: 400 } },
    vertexShader: `attribute vec3 tint; attribute float size; varying vec3 colour; uniform float scale;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; colour = tint; gl_PointSize = size * scale / max(.5, -p.z); }`,
    fragmentShader: `varying vec3 colour;
      void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard;
        gl_FragColor = vec4(colour * (.72 + .34 * dot(vec3(p.x, -p.y, sqrt(1. - r)), normalize(vec3(.4, .8, .6)))), 1.);
        #include <colorspace_fragment>
      }`,
  })
  const points = new T.Points(geometry, material), dots = new T.Vector2()
  points.frustumCulled = false
  points.onBeforeRender = (renderer, _scene, camera) => { renderer.getDrawingBufferSize(dots); material.uniforms.scale.value = 0.5 * dots.y * (camera as T.PerspectiveCamera).projectionMatrix.elements[5] }
  let next = 0, live = 0
  /** At s, side and h metres above the road. share: less on slow phones, more for big moments. drift: metres a second along the road. */
  function add(kind: Burst, colour: Colour, s: number, side: number, h = 0.1, share = 1, drift = 0) {
    const shape = SHAPES[kind], p = road.at(s, side), n = Math.max(1, Math.round(shape.n * share)), colours = typeof colour === 'number' ? [dyes[colour % dyes.length]] : palette[colour], cos = Math.cos(p.yaw), sin = Math.sin(p.yaw)
    for (let i = 0; i < n; i++) {
      const j = next, a = (i / n) * Math.PI * 2 + Math.random(), v = shape.out * (0.45 + 0.75 * Math.random()), c = colours[Math.floor(Math.random() * colours.length)]
      next = (next + 1) % most
      place.set([p.x + Math.cos(a) * 0.2, p.y + Math.sin(a) * 0.2, p.z + h], 3 * j)
      speed.set([Math.cos(a) * v + drift * cos, Math.sin(a) * v + drift * sin, shape.up * (0.45 + 0.75 * Math.random())], 3 * j)
      tint.set([c.r, c.g, c.b], 3 * j)
      left[j] = whole[j] = shape.life * (0.7 + 0.5 * Math.random())
      big[j] = shape.size * (0.6 + 0.8 * Math.random())
      ground[j] = p.z + 0.03
    }
    live = 1
  }
  function update(dt: number) {
    points.visible = live > 0
    if (!live) return
    live = 0
    for (let i = 0; i < most; i++) {
      if (left[i] <= 0) { size[i] = 0; continue }
      live++
      left[i] -= dt
      const k = 3 * i, slow = Math.exp(-1.6 * dt)
      speed[k] *= slow; speed[k + 1] *= slow; speed[k + 2] -= 11 * dt
      for (let j = 0; j < 3; j++) place[k + j] += speed[k + j] * dt
      if (place[k + 2] < ground[i]) { place[k + 2] = ground[i]; speed[k + 2] *= -0.3; speed[k] *= 0.6; speed[k + 1] *= 0.6 }
      size[i] = big[i] * Math.min(1, Math.max(0, left[i] / whole[i]) * 2.2)
    }
    for (const [name] of attributes) geometry.getAttribute(name).needsUpdate = true
  }
  return { points, add, update, dispose() { geometry.dispose(); material.dispose() } }
}
export type Bursts = ReturnType<typeof makeBursts>
