import { cream, gold, ink, teal, type Model } from './clay'

export const buckets: Model = (k, i) => {
  if (i < 4) {
    k.tube('#1bb9ed', [0, 0, 0], .76, .56, 2.37)
    for (let j = 0; j < 6; j++) {
      const a = j * Math.PI / 3
      k.ball(j % 2 ? '#68eeff' : '#3ed5ee', [.6 * Math.cos(a), .6 * Math.sin(a), -.16], [.22, .22, 1.04], undefined, 6)
      k.ball('#b6fcff', [.56 * Math.cos(a), .56 * Math.sin(a), -.99], [.28, .28, .24], undefined, 6)
    }
    return
  }
  k.tube(teal, [0, 0, 0], .47, .59, .88)
  k.tube('#59dfff', [0, 0, .447], .53, .53, .013)
  for (const d of [-1, 1]) {
    const radius = .57 + d * .063
    k.tube(gold, [0, 0, d * .38], radius, radius, .12)
    k.box(ink, [0, .58 * d, .43], [.065, .063, .85])
    k.ball(cream, [-.515, d * .185, .085], [.096, .13, .15])
    k.ball(ink, [-.6, d * .185, .046], [.047, .065, .079], undefined, 6)
  }
  k.box('#8a4534', [0, 0, .86], [.14, 1.28, .14], .06)
}
