import * as T from 'three'

// The road is z-up. Sample in metres, independent of the folded paint atlas.
export function surface(road: T.Mesh<T.BufferGeometry, T.MeshPhongMaterial>, snow: boolean, low: boolean, id: string) {
  const m = road.material, finish = m.onBeforeCompile, key = m.customProgramCacheKey()
  if (id === 'jungle' || id === 'candy') {
    road.userData.ready = Promise.resolve(true)
    m.customProgramCacheKey = () => `${key}-${id}`
    m.onBeforeCompile = (shader, renderer) => {
      finish.call(m, shader, renderer)
      shader.vertexShader = 'attribute vec3 lane; varying vec3 path;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npath = lane;')
      shader.fragmentShader = 'varying vec3 path;\n' + shader.fragmentShader.replace('#include <envmap_fragment>', `
        #include <envmap_fragment>
        vec2 p = path.xy;
        float patchMix = smoothstep(.08,.92,path.z);
        vec2 cell = floor(p * 42.);
        float grain = fract(52.982*fract(dot(cell,vec2(.06711,.005837))))-.5;
        float nearGrain = grain * (1.-smoothstep(4.,15.,length(vViewPosition)));
        ${id === 'jungle' ? `
          float canopy = sin(p.x*1.7 + sin(p.y*2.3)) + cos(p.y*2.7+p.x*.74) + .4*sin(p.x*5.+p.y*4.);
          outgoingLight *= vec3(.68,.81,.78) + .34*smoothstep(-1.4,.6,canopy) + .24*nearGrain;
        ` : `
          vec3 eye = normalize(vViewPosition);
          float rim = pow(1.-max(0.,dot(eye,normal)),3.);
          float ripple = .5+.5*cos(4.*p.y+sin(p.x*2.)+eye.y*9.);
          outgoingLight += vec3(1.,.81,.95)*(1.-patchMix)*(.29*rim+.09*pow(ripple,5.));
          outgoingLight *= 1.+patchMix*nearGrain*.65;
        `}
      `)
    }
    return
  }
  const maps = ['grain', 'baseSlope', 'patchSlope'].map(() => ({ value: null as T.Texture | null }))
  const ready = { value: 0 }
  let disposed = false
  m.addEventListener('dispose', () => {
    disposed = true
    for (const map of maps) map.value?.dispose()
  })
  road.onAfterRender = () => {
    road.onAfterRender = () => {}
    const loader = new T.TextureLoader()
    const names = snow ? ['mountain', 'snow', 'ice'] : ['desert', 'sand', 'mud']
    road.userData.ready = Promise.all(names.slice(0, low ? 1 : 3).map(async (name, i) => {
      const tex = await loader.loadAsync(`/assets/ground/${name}.webp`)
      if (disposed) return tex.dispose()
      tex.wrapS = tex.wrapT = T.RepeatWrapping
      tex.anisotropy = low ? 1 : 4
      maps[i].value = tex
    })).then(() => {
      ready.value = 1
      return true
    }).catch(() => false) // Keep the painted track offline.
  }
  m.customProgramCacheKey = () => `${key}-ground-${snow}-${low}`
  m.onBeforeCompile = (shader, renderer) => {
    finish.call(m, shader, renderer)
    Object.assign(shader.uniforms, { grain: maps[0], baseSlope: maps[1], patchSlope: maps[2], ready })
    shader.vertexShader = 'attribute vec3 lane; varying vec3 path; varying vec2 ground;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        path = lane;
        ground = position.xy;`)
    shader.fragmentShader = `
      varying vec3 path;
      varying vec2 ground;
      uniform float ready;
      uniform sampler2D grain, baseSlope, patchSlope;
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float wet = smoothstep(.05,.95,path.z);
      if (ready > .5) {
        vec2 tile = ground * ${snow ? '.31' : '.22'};
        vec2 broad = mat2(.61,.79,-.79,.61)*tile*.39;
        vec2 grey = texture2D(grain,tile).rg*.72 + texture2D(grain,broad).rg*.28;
        float value = mix(grey.r,grey.g,wet) - .745;
        float mottling = sin(ground.x*.47+sin(ground.y*.68)) * cos(ground.y*.31-ground.x*.13);
        diffuseColor.rgb *= 1. + value * ${snow ? '.78' : '1.14'} + mottling * ${snow ? 'vec3(.09,.054,.025)' : 'vec3(.045,.11,.16)'};
        ${low ? '' : `
          vec2 slope = mix(texture2D(baseSlope,tile).rg,texture2D(patchSlope,tile).rg,wet) - .5;
          normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,-slope.y)*${snow ? '1.07' : '1.32'});
        `}
      }
    `).replace('#include <lights_phong_fragment>', `#include <lights_phong_fragment>
      ${snow ? `material.specularColor += vec3(.49,.62,.72) * wet;
        material.specularShininess += wet * 56.;` : ''}`)
      .replace('#include <envmap_fragment>', `#include <envmap_fragment>
        ${snow ? `
          vec3 eye = normalize(vViewPosition);
          float fresnel = pow(1.-clamp(dot(normal,eye),0.,1.),3.);
          vec3 skyRay = reflect(-eye,normal) * mat3(viewMatrix);
          float sheen = smoothstep(.78,.98,cos(10.*skyRay.y+2.*skyRay.x));
          outgoingLight = mix(outgoingLight, vec3(.69,.91,1.), wet*(.042+.76*fresnel+.16*sheen));
          ${low ? '' : `
            vec2 cell = floor(ground*29.);
            float crystal = fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
            float gleam = pow(max(0., cos(crystal*512. + dot(eye,vec3(8.,14.,5.)))),12.);
            outgoingLight += vec3(.95)*step(.967,crystal)*gleam*(1.-wet)*(1.-smoothstep(4.,14.,length(vViewPosition)));
          `}
        ` : ''}`)
  }
}
