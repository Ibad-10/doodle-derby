import type { CourseDef } from '../course.js'

// Temporary race clock. Each part is in road metres, radians about forward and left.
export function pose(o: CourseDef['obstacles'][number], t: number) {
  const part = (side: number, z = 0, roll = 0, tilt = 0, s = o.s) =>
    ({ s, side: side + (o.side ?? 0), z, roll, tilt })
  const wave = Math.sin(t * 2)
  const lift = Math.max(0, Math.sin(t * 1.75)) ** 3
  const pair = [-1, 1]
  switch (o.kind) {
    case 'pots': return [-1, 0, 1].map(i => {
      const a = Math.sin(t * 2 - i)
      return part(i * 2.6 + .45 * a, .68, a * .7)
    })
    case 'cart': return [part(4.2 * wave, 0, .1 * wave)]
    case 'boulder': return [part(4.6 * wave, 1.27, -3.6 * wave)]
    case 'geyser': return [part(0, 1.45 * lift)]
    case 'beetle': return [part(0, 3.95 + .12 * wave), ...pair.map(i => part(i, 4, i * (.1 + .35 * lift))), part(0, .13 + .3 * lift, 0, -.27 * lift)]
    case 'buckets': return pair.map(i => part(i * 2.25, 1.75, i * .16, Math.max(0, i * wave) * 1.4))
    case 'boots': return pair.map(i => part(i * 1.6, 2.8 * Math.max(0, i * wave), 0, .18 * i * wave))
    case 'logs': return pair.map(i => part(i * 2.8, .56, 0, wave * 3, o.s + i * wave * 1.65))
    case 'lift': return [part(5.4 * Math.sin(t * Math.PI / 4), 0)]
    case 'zipper': return pair.map(i => part(i * (1.9 + wave * .95), .18))
    case 'plough': return [part(3.6 * wave, 0)]
    case 'snowball': {
      const travel = (t * 4 % 20 + 20) % 20
      return [part(2 * Math.sin(t), 1.52, .22 * wave, travel / 1.52, o.s - 9 + travel)]
    }
  }
}
