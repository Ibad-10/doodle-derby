import * as T from 'three'
import { cream, gold, half, type Clay } from './clay'
import { collection, eyes, twist } from './kit'

const jam = '#ed2266', cocoa = '#713028', mint = '#33ddc5', plum = '#974ddc'
const sweets = [jam, mint, gold, plum]

function sprinkles(k: Clay, radius: number, z: number) {
  for (let i = 0; i < (k.low ? 5 : 12); i++) {
    const a = i*2.4, r = radius * (.39 + (i%3)*.22)
    k.box(sweets[i%4], [Math.cos(a)*r,Math.sin(a)*r,z], [.15,.064,.055], 0, [0,0,a*4])
  }
}

export const models = collection({
  Tree(k) {
    k.tube(cream, [0,0,1.29], .114,.11,2.85)
    k.add(new T.CylinderGeometry(1.26,1.26,.42,k.low ? 14 : 20).rotateZ(half), '#ff578f', [0,0,3])
    const line = []
    for (let i = 0; i <= 48; i++) {
      const a = i*.34, r = .087+i*.022
      line.push(new T.Vector3(-.21,r*Math.cos(a),3+r*Math.sin(a)))
    }
    if (k.low) {
      // The far spiral only needs its front ribbon, not a round tube.
      const pos = [], indices = []
      for (const [i, p] of line.entries()) {
        const a = i*.34, j = 2*i
        for (const d of [-.119,.119]) pos.push(-.214,p.y+d*Math.cos(a),p.z+d*Math.sin(a))
        if (i) indices.push(j-2,j,j-1,j-1,j,j+1)
      }
      const spiral = new T.BufferGeometry().setIndex(indices).setAttribute('position', new T.Float32BufferAttribute(pos,3))
      spiral.computeVertexNormals()
      k.add(spiral, cream, [0,0,0])
    } else k.add(new T.TubeGeometry(new T.CatmullRomCurve3(line),45,.119,4), cream, [0,0,0])
    for (const d of [-1,1]) k.ball(mint, [0,d*.28,1.48], [.13,.4,.18], [d*.43,0,0], 6)
    k.ball(gold, [-.14,0,1.43], [.19,.19,.19], undefined, 6)
  },
  Border(k) {
    for (const d of [-1,0,1]) {
      k.ball(sweets[d+1], [.24*Math.abs(d),.56*d,.16], [.42,.4,d ? .61 : .93], undefined, 7)
      k.ball(cream, [-.34+.24*Math.abs(d),.56*d+.094,d ? .39 : .56], [.043,.052,.115], [0,.25,0], 5)
    }
  },
  Hill(k) {
    const rings = [[5.2,-1],[5.2,4.2],[5,4.57],[4.42,4.79],[4.42,5.36],[4.94,5.62],[5,6.1],[4.83,6.61],[4.28,7],[.01,7.2]]
    const g = new T.LatheGeometry(rings.map(([r,h]) => new T.Vector2(r,h)), k.low ? 10 : 14).rotateX(half)
    const p = g.attributes.position, colors = []
    for (let j = 0; j < p.count; j++) {
      const z = p.getZ(j)
      colors.push(...new T.Color(z > 4.7 && z < 5.5 ? cream : z < 4.5 ? '#d27439' : '#ffb95d').toArray())
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors,3))
    k.add(g, '#ffffff', [0,0,0])
    for (let j = 0; j < 5; j++) {
      const a = j*Math.PI*.4
      k.ball(cocoa, [4.18*Math.cos(a),4.18*Math.sin(a),6.93], [.46,.46,.38], undefined, 5)
    }
  },
  Cake(k) {
    for (let i = 0; i < 3; i++) {
      const r = 1.98-i*.48, z = .62+i*1.25
      k.tube(i === 1 ? jam : '#ffa64c', [0,0,z], r,r,1.32, undefined, 16)
      k.tube(cream, [0,0,z+.61], r+.07,r+.06,.34, undefined, 16)
      for (let j = 0; j < 11; j++) {
        const a = j*2*Math.PI/11
        k.ball(cream, [r*Math.cos(a),r*Math.sin(a),z+.48], [.14,.24,j%2 ? .32 : .45], [0,0,a], 5)
      }
    }
    sprinkles(k, 1, 3.92)
    k.ball(jam, [0,0,4.24], [.55,.55,.51], undefined, 10)
    k.tube('#387746', [0,.12,4.96], .069,.045,.79, [-.4,0,0])
  },
  Rock(k) {
    k.ball('#ff2974', [0,0,0], [1,1,1], undefined, 16)
    for (let j = 0; j < 12; j++) {
      const a = j*Math.PI/6
      k.ball(sweets[(j%3)+1], [-.36,.907*Math.cos(a),.907*Math.sin(a)], [.139,.094,.139], [a,0,0], 6)
    }
    eyes(k,-.929,.264,.067,.181)
    k.ball(cream, [-.76,.14,.599], [.064,.25,.103], [0,.71,0])
    k.ball(cocoa, [-.96,0,-.25], [.052,.107,.123], undefined, 6)
    k.round(1.08)
  },
  Pot(k) {
    k.tube('#b35032', [0,0,-.352], .38,.49,.696)
    k.tube('#f6ac42', [0,0,-.071], .52,.52,.156)
    k.ball(cream, [0,0,.109], [.545,.545,.245])
    k.ball('#ff8aba', [0,0,.33], [.39,.39,.215])
    k.ball(jam, [0,0,.568], [.16,.16,.16])
    eyes(k,-.422,.163,-.29,.112)
  },
  Log(k) { twist(k, [jam, cream, mint]) },
  Rope(k) {
    k.tube(plum, [0,0,.5], .056,.05,1, undefined, 6)
    for (let i = 1; i < 5; i++) k.ball(sweets[i%4], [0,0,i*.186], [.117,.117,.024], undefined, 6)
  },
  Vent(k) {
    k.tube(cocoa, [0,0,0], .94,.91,.17)
    k.tube('#ffb875', [0,0,.117], .92,.93,.103)
    k.tube(cocoa, [0,0,.17], .823,.823,.031)
  },
  Jet(k) {
    k.tube(cocoa, [0,0,-.11], .79,.47,1.98)
    k.ball('#a3472e', [0,0,.81], [.81,.81,.307], undefined, 9)
    for (let j = 0; j < 7; j++) {
      const a = j*Math.PI*2/7
      k.ball(j%2 ? cocoa : '#a3472e', [.6*Math.cos(a),.6*Math.sin(a),.32], [.198,.21,.53+j%2*.28], undefined, 5)
    }
    k.ball(cream, [0,0,1.053], [.46,.46,.108])
    sprinkles(k, .41, 1.145)
  },
  Pail(k) {
    k.tube('#ffced9', [0,0,0], .49,.584,.86)
    k.tube(cream, [0,0,.36], .606,.606,.17)
    k.tube(jam, [0,0,-.36], .53,.53,.124)
    k.ball(jam, [-.52,0,0], [.076,.247,.21])
    for (const d of [-1,1]) k.ball('#4ba653', [-.555,d*.085,.167], [.053,.14,.072], [d*.44,0,0], 6)
  },
})
