import { cream, gold, ink, type Model } from './clay'

export const logs: Model = (k, part) => {
  if (part >= 3) {
    k.tube('#5d3632', [0, 0, 0], .049, .049, 4.96, undefined, 6)
    for (const z of [-1.93, 2.33]) k.tube(gold, [0, 0, z], .086, .086, .19)
    return
  }
  k.tube('#9a4931', [0, 0, 0], .4, .4, 1.95)
  for (const d of [-1, 1]) {
    k.tube('#623039', [0, 0, d * .64], .424, .424, .13)
    k.tube('#8e3f2a', [0, 0, d * 1.085], .335, .335, .25)
    k.tube(cream, [0, 0, d * 1.21], .298, .298, .045)
    k.tube('#d28145', [0, 0, d * 1.24], .222, .222, .026)
    k.tube('#ffd18b', [0, 0, d * 1.26], .157, .157, .02)
    for (const side of [-1, 1]) k.ball(ink, [-.045, side * .095, d * 1.27], [.06, .04, .026], undefined, 6)
    k.ball('#e49859', [-.37, .08, d * .3], [.04, .08, .21], undefined, 6)
  }
  k.tube(gold, [0, 0, 0], .43, .43, .14)
}
