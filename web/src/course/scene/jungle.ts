import { cream, gold, ink, type Clay } from './clay'
import { collection, eyes, twist } from './kit'

const fern = '#18804c', lime = '#93d936', jade = '#11aa68', berry = '#f43659'

function flower(k: Clay, z: number, size: number) {
  for (let j = 0; j < 5; j++) {
    const a = j*Math.PI*.4
    k.ball(j % 2 ? '#ff7764' : berry, [0, size*Math.cos(a), z+size*Math.sin(a)],
      [size*.54,size*1.13,size*.81], [a,0,0], 5)
  }
  k.ball(gold, [-size*.47,0,z], [size*.57,size*.77,size*.77], undefined, 6)
}

export const models = collection({
  Tree(k) {
    k.tube('#6c3932', [0,0,1.84], .4,.21,3.98, [0,-.09,0], 7)
    for (let i = 0; i < 7; i++) {
      const a = i*Math.PI*2/7, h = i%2 ? 3.8 : 4.22
      k.ball([jade,fern,lime][i%3], [-.34+.77*Math.cos(a),.77*Math.sin(a),h],
        [1.27,.63,.28], [0,i%2 ? .25 : -.24,a], 8)
    }
    for (const d of [-1,1]) k.ball('#cf732f', [-.49,d*.27,3.48], [.32,.32,.37], undefined, 6)
  },
  Border(k) {
    for (let i = -2; i <= 2; i++) {
      const a = i*.51
      k.ball([fern,jade,lime,fern,jade][i+2], [.22*Math.cos(i*3),.53*Math.sin(a),.56*Math.cos(a)],
        [.16,.32,.79], [-a,.2*Math.sin(i*4),.23*i], 6)
    }
    flower(k, .89, .18)
  },
  Hill(k) {
    k.tube('#195348', [0,0,2.8], 4.7,3,9, undefined, 8)
    for (let j = 0; j < 4; j++) {
      const a = j*1.57
      k.ball(['#237754','#2c9356','#348953','#52a745'][j], [1.9*Math.sin(a),1.9*Math.cos(a),4.1+j*1.16],
        [3.45,3.45,3.28], undefined, 12)
    }
  },
  Temple(k) {
    for (let i = 0; i < 4; i++)
      k.box(i === 2 ? '#447566' : '#769775', [0,0,.43+i*.92], [3.2-i*.34,3.2-i*.34,.99], .18)
    k.box('#274a42', [-1.32,0,1.4], [.39,1.36,1.48], .16)
    for (const d of [-1,1]) {
      k.box(gold, [-1.15,d*.58,2.96], [.15,.42,.22], .075)
      k.box('#44624e', [-1.18,d*.58,3.2], [.21,.81,.25], .09, [d*.21,0,0])
    }
    k.box('#89bf34', [0,0,3.74], [2.78,2.79,.56], .25)
    k.box('#8ba771', [-1.22,0,2.63], [.53,.44,.69], .1)
  },
  Rock(k) {
    k.ball('#87412a', [0,0,0], [1,1,1], undefined, 16)
    for (let j = 0; j < 10; j++) {
      const a = j*Math.PI/5
      k.ball(j%2 ? '#aa6131' : '#683121', [0,.86*Math.cos(a),.86*Math.sin(a)], [.64,.16,.092], [a,0,0], 6)
    }
    k.ball('#eac28b', [-.905,0,0], [.114,.44,.44])
    for (const d of [-1,1]) k.ball('#462134', [-1,d*.175,.107], [.058,.111,.12], undefined, 7)
    k.ball('#462134', [-1,0,-.184], [.052,.088,.126], undefined, 7)
    k.round(1.07)
  },
  Pot(k) {
    k.tube(fern, [0,0,-.42], .47,.31,.56)
    k.tube(lime, [0,0,-.19], .5,.49,.15)
    k.ball(berry, [0,0,.25], [.5,.5,.47], undefined, 10)
    k.ball('#641535', [-.35,0,.16], [.16,.364,.14])
    for (const d of [-1,1]) {
      k.tube(cream, [-.485,d*.145,.205], .008,.067,.147, undefined, 5)
      k.ball('#ffac61', [0,d*.27,.566], [.124,.084,.121], undefined, 5)
    }
    eyes(k,-.344,.18,.45,.125)
  },
  Log(k) { twist(k, ['#174e3a', lime, fern]) },
  Rope(k) {
    k.tube(fern, [0,0,.5], .056,.042,1, undefined, 6)
    for (let j = 0; j < 5; j++)
      k.ball(j%2 ? lime : jade, [0,j%2 ? .156 : -.156,.2+j*.147], [.066,.24,.033], [j%2 ? .36 : -.36,0,0], 5)
  },
  // A hippo in a pond's worth of lily pads. Racers come from behind, so it looks back at them over its shoulder.
  Shell(k) {
    k.box('#7d6f9e', [0,0,0], [2,2.53,.56], .27)
    k.ball('#9587b5', [-.9,0,-.03], [.16,.8,.2])
    k.tube('#5d5080', [-1.02,0,.1], .05,.03,.2, [0,-.2,0], 5)
    for (const y of [-.86,.86]) {
      k.tube('#665a88', [-.78,y,-.2], .24,.21,.2, undefined, 8)
      for (const d of [-1,0,1]) k.ball(cream, [-.98,y+d*.13,-.25], [.05,.055,.05], undefined, 5)
    }
  },
  Head(k) {
    k.ball('#8c7dae', [.06,0,.36], [.5,.72,.52], undefined, 10)
    k.ball('#ab9cc9', [-.3,0,.36], [.36,.8,.34], undefined, 10)
    for (const d of [-1,1]) {
      k.ball('#4a3d68', [-.62,d*.3,.5], [.05,.1,.075], undefined, 6)
      k.tube(cream, [-.52,d*.42,.1], .075,.055,.2, undefined, 6)
      k.ball('#8c7dae', [.12,d*.6,.94], [.1,.17,.2], [d*-.4,0,0], 6)
      k.ball('#f0a3b6', [.04,d*.6,.94], [.06,.1,.13], [d*-.4,0,0], 5)
    }
    eyes(k,-.2,.3,.9,.19)
  },
  Wing(k) {
    k.ball(fern, [0,.643,.03], [.95,.633,.1], undefined, 10)
    k.ball(lime, [0,.643,.055], [.8,.52,.1], undefined, 10)
    for (let i = 0; i < 5; i++) k.ball(cream, [.4+.13*Math.cos(i*1.257),.64+.13*Math.sin(i*1.257),.17], [.1,.1,.05], undefined, 5)
    k.ball(gold, [.4,.64,.21], [.07,.07,.05], undefined, 5)
  },
  Vent(k) {
    k.tube(fern, [0,0,0], .91,.85,.16)
    for (let i = 0; i < 6; i++) {
      const a = i*Math.PI/3
      k.ball(lime, [.79*Math.cos(a),.79*Math.sin(a),.09], [.24,.27,.11], [0,0,a], 5)
    }
  },
  Jet(k) {
    k.tube('#1bc5ae', [0,0,-.1], .76,.54,2)
    for (let j = 0; j < 7; j++) {
      const a = j*Math.PI*2/7
      k.ball(j%2 ? '#ff6195' : '#ff9887', [.47*Math.cos(a),.47*Math.sin(a),.84], [.39,.26,.18], [0,-.36,a], 6)
    }
    k.ball(gold, [0,0,.963], [.53,.53,.16])
  },
})
