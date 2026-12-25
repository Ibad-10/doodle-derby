import { cream, gold, teal, type Model } from './clay'

export const geyser: Model = k => {
  k.tube('#88412c', [0, 0, -.91], .56, 1.13, 1.87)
  k.tube(gold, [0, 0, .06], 1.38, 1.42, .19)
  k.tube(teal, [0, 0, .17], 1.29, 1.24, .1)
  for (const i of [-1, 1]) {
    k.box(cream, [0, i * .34, .227], [.19, .91, .022], 0, [0, 0, i * .62])
    k.ball('#f59039', [0, i * 1.54, -.33], [.22, .21, .63], [i * .4, 0, 0])
    k.ball(gold, [0, i * 1.81, .52], [.14, .14, .16])
  }
}
