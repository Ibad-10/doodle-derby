import { cream, gold, ink, teal, type Model } from './clay'

export const beetle: Model = (k, part) => {
  if (!part) {
    k.box(ink, [0, 0, .01], [2, 2.55, .52], .24)
    k.box(gold, [0, 0, .19], [2.04, 2.61, .2], .09)
    for (const d of [-1, 1]) {
      for (let j = -1; j <= 1; j++)
        k.ball('#40314c', [.69 * j, d * 1.15, -.18], [.23, .24, .14], undefined, 7)
      k.ball(cream, [-.977, d * .38, -.01], [.08, .237, .222])
      k.ball(ink, [-1.042, d * .38, -.045], [.04, .132, .127])
      k.ball(teal, [-1, d * .38, .132], [.08, .244, .094], [d * .2, 0, 0])
      k.ball(cream, [-1.08, d * .34, .007], [.016, .037, .037], undefined, 5)
      k.box(cream, [0, d * .22, .296], [.21, .62, .03], 0, [0, 0, d * .68])
    }
  } else if (part === 1) {
    k.ball(ink, [0, 0, 0], [.45, .45, .45], undefined, 12)
    for (const d of [-1, 1]) {
      k.tube(ink, [.12, d * .32, .51], .04, .03, .59, [-d * .52, 0, 0])
      k.ball(gold, [.12, d * .46, .76], [.106, .106, .106])
      k.ball(cream, [.35, d * .19, .12], [.1, .15, .15])
      k.ball(ink, [.433, d * .18, .095], [.04, .065, .072])
    }
  } else {
    k.box('#006472', [0, 0, 0], [1.92, 1.3, .12], .06)
    k.box(teal, [0, 0, .046], [1.78, 1.18, .074], .036)
    for (const d of [-1, 1]) {
      for (const a of [-1, 1]) k.tube(gold, [.59 * d, .26 * a, .085], .14, .14, .016)
      k.ball('#084f68', [.58 * d, 0, -.063], [.21, .21, .018], undefined, 7)
      k.box(cream, [0, .19 * d, .094], [.18, .57, .029], 0, [0, 0, d * .63])
    }
  }
}
