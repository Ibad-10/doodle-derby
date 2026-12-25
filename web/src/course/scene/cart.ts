import { cream, gold, half, ink, red, teal, type Model } from './clay'

export const cart: Model = k => {
  k.box(teal, [0, 0, .52], [1.2, 2.36, .41], .16)
  k.tube('#914931', [0, .6, 1.84], .069, .056, 2.65)
  k.ball(gold, [0, .6, 3.22], [.14, .14, .14])
  for (const i of [-1, 1]) {
    k.tube(ink, [0, .76 * i, .36], .37, .37, 1.37, [0, half, 0])
    k.tube(gold, [-.72, .76 * i, .36], .23, .23, .09, [0, half, 0])
  }
  for (let j = 0; j < 6; j++) {
    const width = 1.82 - j * .29
    k.box(j % 2 ? cream : red, [-.07 - .14 * Math.sin(j * .6), .55 - width / 2, .99 + .36 * j],
      [.24, width, .44], .095)
  }
}
