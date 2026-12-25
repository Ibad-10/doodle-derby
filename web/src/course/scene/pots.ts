import { cream, gold, ink, teal, type Model } from './clay'

export const pots: Model = k => {
  const clay = '#db502a'
  k.tube(clay, [0, 0, -.28], .39, .51, .83)
  k.tube(clay, [0, 0, .28], .51, .34, .32)
  k.tube(clay, [0, 0, .53], .33, .43, .23)
  k.tube(gold, [0, 0, .64], .46, .46, .12)
  k.tube(ink, [0, 0, .7], .34, .34, .012)
  k.tube(cream, [0, 0, -.33], .48, .51, .26)
  k.tube(teal, [0, 0, -.33], .5, .51, .12)
  for (const d of [-1, 1]) {
    k.ball(clay, [0, d * .43, .37], [.085, .147, .23], [d * .38, 0, 0])
    k.ball(cream, [-.445, d * .17, .11], [.096, .123, .155])
    k.ball(ink, [-.515, d * .17 + .032, .12], [.04, .06, .083], undefined, 6)
  }
  k.ball(ink, [-.49, 0, -.096], [.034, .068, .082], undefined, 6)
}
