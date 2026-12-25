import { cream, gold, ink, teal, type Model } from './clay'

export const buckets: Model = k => {
  k.tube(teal, [0, 0, 0], .62, .87, 1.37)
  for (const i of [-1, 1]) {
    const radius = .8 + .1 * i
    k.tube(gold, [0, 0, .55 * i], radius, radius, .16)
    k.box(ink, [0, .86 * i, .87], [.11, .1, 1.5])
    k.ball(cream, [-.8, i * .24, .21], [.12, .16, .17])
    k.ball(ink, [-.91, i * .24, .21], [.07, .09, .1])
  }
  k.box('#8a4534', [0, 0, 1.59], [.19, 1.96, .19], .09)
  k.ball('#47ddeb', [0, 0, .66], [.86, .85, .23])
  k.ball('#91fbff', [-.39, .24, .89], [.11, .26, .044])
}
