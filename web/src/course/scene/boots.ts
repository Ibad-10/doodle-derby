import { cream, gold, ink, red, type Model } from './clay'

export const boots: Model = (k, i) => {
  k.box(ink, [0, 0, .26], [2.75, 1.73, .39], .19)
  k.box(i ? '#1665ae' : red, [-.15, 0, .75], [2.64, 1.69, 1.06], .49)
  k.box(i ? '#1665ae' : red, [.44, 0, 1.51], [1.5, 1.6, 1.99], .4)
  k.box(cream, [.44, 0, 2.42], [1.84, 1.94, .59], .28)
  k.box(ink, [.44, 0, 2.71], [1.25, 1.32, .05])
  for (const j of [0, 1, 2]) k.box(gold, [-.36, 0, 1.31 + j * .31], [.17, 1.27, .13], .06)
  for (let j = -2; j <= 2; j++) k.box(ink, [j * .54, 0, .09], [.34, 1.61, .18])
}
