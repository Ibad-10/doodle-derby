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
  Shell(k) {
    k.box('#845391', [0,0,0], [2,2.53,.52], .25)
    k.box('#e47da0', [0,0,.226], [1.96,2.47,.154], .075)
    k.ball('#bb78a0', [-.86,0,-.022], [.21,.78,.27])
    for (const d of [-1,1]) {
      k.ball('#542b56', [-1.04,.36*d,.051], [.049,.135,.075], undefined, 6)
      k.ball('#76427d', [0,d*1.18,-.15], [.4,.18,.134], undefined, 6)
      k.tube(cream, [-.86,d*.83,.235], .12,.076,.26)
    }
  },
  Head(k) {
    k.ball('#955896', [0,0,.21], [.54,1.04,.65], undefined, 10)
    eyes(k,-.31,.49,.67,.228)
    for (const d of [-1,1]) k.ball('#cf7ea7', [0,d*.95,.68], [.135,.22,.25])
  },
  Wing(k) {
    k.ball('#ae69a6', [0,.643,.038], [.96,.633,.161], undefined, 10)
    k.ball('#e786a5', [0,.65,-.068], [.87,.61,.081])
    for (const d of [-1,1]) k.ball(cream, [d*.45,.64,.171], [.12,.14,.062], undefined, 6)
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
