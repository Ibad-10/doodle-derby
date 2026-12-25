import { cream, gold, half, ink, red, teal, type Model } from './clay'

export const cart: Model = k => {
  k.box(teal, [0, 0, -.36], [1.17, 1.6, .48], .16)
  k.box(gold, [0, 0, -.16], [1.21, 1.62, .11], .05)
  for (const d of [-1, 1]) {
    k.tube(ink, [0, .49 * d, -.55], .29, .29, 1.23, [0, half, 0])
    k.tube(gold, [-.63, .49 * d, -.55], .17, .17, .065, [0, half, 0])
    k.box(cream, [-.67, .49 * d, -.55], [.03, .2, .05], 0, [.8, 0, 0])
  }
  k.tube(ink, [0, .65, .33], .062, .062, 1.04)
  k.ball(gold, [0, .65, .78], [.09, .09, .09], undefined, 6)
  // Taper both edges along a single diagonal, with a belly in the sail.
  for (let j = 0; j < 5; j++) {
    const first = k.positions.length
    k.box(j % 2 ? cream : red, [0, 0, .005 + j * .169], [.35, 1, .174], .048)
    for (let v = first; v < k.positions.length; v += 3) {
      const t = (k.positions[v + 2] + .08) / .85
      k.positions[v + 1] = .59 + (k.positions[v + 1] - .5) * (1.38 - 1.12 * t)
      k.positions[v] -= .39 * Math.sin(Math.PI * t)
    }
  }
  k.box(gold, [0, .37, .74], [.06, .55, .16], .029)
  for (const d of [-1, 1]) {
    k.ball(cream, [-.58, .18 * d, -.36], [.076, .128, .127])
    k.ball(ink, [-.64, .18 * d + .03, -.36], [.044, .059, .071])
  }
}
