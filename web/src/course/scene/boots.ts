import { cream, gold, ink, red, type Model } from './clay'

export const boots: Model = (k, i) => {
  const leather = i % 2 ? '#1665ae' : red
  k.box(ink, [0, 0, -.36], [1.52, 1.4, .2], .09)
  k.box(leather, [0, 0, -.11], [1.48, 1.37, .42], .2)
  k.box(leather, [.31, 0, .16], [.83, 1.21, .61], .2)
  k.box(cream, [.31, 0, .45], [.94, 1.36, .21], .101)
  k.box(ink, [.31, 0, .56], [.73, 1.08, .04], .02)
  k.ball(leather, [-.48, 0, -.093], [.33, .667, .24])
  for (const j of [0, 1, 2]) k.box(gold, [-.4 + j * .128, 0, .153 + j * .082], [.101, .9, .086], .04)
  for (const d of [-1, 1]) k.box(gold, [0, .69 * d, -.244], [1.27, .034, .05])
  for (let j = -2; j <= 2; j++) k.box(ink, [j * .29, 0, -.46], [.17, 1.26, .09])
}
