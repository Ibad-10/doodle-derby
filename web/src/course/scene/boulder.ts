import { cream, ink, type Model } from './clay'

export const boulder: Model = k => {
  k.ball('#a34232', [0, 0, 0], [1.29, 1.29, 1.29], undefined, 16)
  for (let i = 0; i < 9; i++) {
    const a = i * 2 * Math.PI / 9
    k.ball(i % 2 ? '#b54b32' : '#c8593a', [0, Math.cos(a), Math.sin(a)], [.74, .36, .41], [a, 0, 0], 7)
  }
  for (const d of [-1, 1]) {
    k.ball(cream, [-1.07, d * .4, .22], [.2, .36, .43])
    k.ball(ink, [-1.23, d * .38, .2], [.11, .17, .27])
    k.ball(cream, [-1.32, d * .38, .31], [.038, .066, .07])
    k.ball('#592936', [-1, d * .48, .74], [.13, .36, .104], [d * .32, 0, 0])
  }
  k.ball(ink, [-1.12, 0, -.4], [.13, .28, .31])
  k.box(cream, [-1.23, .07, -.24], [.095, .2, .17], .045)
  for (let i = 0; i < k.positions.length; i++) k.positions[i] *= .775
  k.round(1.095)
}
