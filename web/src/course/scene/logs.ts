import { cream, half, type Model } from './clay'

export const logs: Model = k => {
  k.tube('#9a4931', [0, 0, 0], .57, .57, 3.51, [half, 0, 0])
  for (const i of [-1, 1]) {
    for (const [j, color] of [cream, '#be663b', '#ffc873', '#bf5933'].entries())
      k.tube(color, [0, i * (1.76 + j * .012), 0], .47 - j * .12, .47 - j * .12, .025, [half, 0, 0])
    k.ball('#faffff', [0, i * 1.09, .44], [.42, .65, .19])
    k.tube('#6b372a', [0, i * .53, 0], .59, .59, .15, [half, 0, 0])
  }
  k.tube('#96402e', [-.46, .16, .24], .19, .13, .65, [0, -1.12, 0])
}
