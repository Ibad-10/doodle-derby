import * as T from 'three'
import type { Level } from './follow'

const sun = new T.Vector3(.45, .81, -.54).normalize()

export function daylight(snow: boolean, quality: Level, id = '') {
  const jungle = id === 'jungle', candy = id === 'candy'
  const haze = new T.Color(jungle ? '#b6efd4' : candy ? '#ffdfed' : snow ? '#c5e8ff' : '#ffdbad')
  const uniforms = {
    air: { value: haze }, toward: { value: sun },
    blue: { value: new T.Color(jungle ? '#27bfc1' : candy ? '#a799f6' : snow ? '#2374c9' : '#139ab5') },
  }
  const sky = new T.Mesh(new T.SphereGeometry(175, 12, 7), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 air, blue, toward;
      void main() {
        vec3 d = normalize(ray);
        vec3 col = mix(air, blue, smoothstep(-.022,.18,d.y));
        float glow = pow(max(0.,dot(d,toward)), 9.);
        gl_FragColor = vec4(col + vec3(1.,.91,.66)*glow,1.);
        #include <colorspace_fragment>
      }`,
  }))
  sky.renderOrder = 1
  const light = new T.DirectionalLight(jungle ? '#fff3b6' : candy ? '#fff8fc' : snow ? '#fff8ec' : '#fff1d6', 2.08)
  light.castShadow = quality > 0
  const size = quality === 2 ? 1024 : 512
  light.shadow.mapSize.set(size, size)
  light.shadow.radius = 2.6
  light.shadow.normalBias = .024
  light.shadow.bias = -.0003
  Object.assign(light.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: .5, far: 46 })
  light.shadow.camera.updateProjectionMatrix()
  const fill = new T.HemisphereLight(snow ? '#cee3ff' : '#fff0dd', snow ? '#8aade6' : '#ffb694', 1.72)
  if (jungle || candy) {
    fill.color.set(jungle ? '#deffed' : '#e1e0ff')
    fill.groundColor.set(jungle ? '#60ad85' : '#ffadda')
  }

  // Limit haze and the high-quality colour curve to our materials, not global shader chunks.
  function finish(vertexColors = true) {
    const m = new T.MeshPhongMaterial({ vertexColors, toneMapped: false, shininess: 18, specular: '#24212a' })
    m.customProgramCacheKey = () => `clay${quality}`
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader = 'uniform vec3 air, toward;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 ray = -vViewPosition * mat3(viewMatrix);
        float dist = length(ray);
        float height = max(0.,cameraPosition.y + ray.y * .6);
        float dust = smoothstep(8.,56.,dist) * (.38 + .48*exp(-height*.079)) + .14*smoothstep(45.,105.,dist);
        float sunward = pow(max(0.,dot(ray/dist,toward)),6.);
        vec3 mist = air + vec3(.32,.25,.15)*sunward;
        ${quality === 2 ? `outgoingLight *= .95 + .11 * smoothstep(.06,.65,outgoingLight);
          outgoingLight += vec3(.004,.003,.012) * (1. - min(outgoingLight,1.));` : ''}
        outgoingLight = mix(outgoingLight, mist, min(.81,dust));
        #include <opaque_fragment>
      `)
    }
    return m
  }
  function update(eye: T.Vector3, focus: T.Vector3) {
    sky.position.copy(eye)
    light.target.position.copy(focus)
    light.position.copy(focus).addScaledVector(sun, 24)
  }
  return { light, sky, fill, finish, update }
}
