// Stand-in until shared/guess.ts is merged. Then this file becomes one line:
// export { judge, guessPoints } from '../../shared/guess'
export type Level = 'easy' | 'medium' | 'hard'

const plain = (text: string) =>
  text.normalize('NFD').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/^\s*(a|an|the) /, '').replace(/ /g, '').replace(/s$/, '')

function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
}

export function judge(guess: string, answer: string): 'right' | 'close' | 'wrong' {
  const a = plain(guess),
    b = plain(answer)
  if (!a || !b) return 'wrong'
  return a === b ? 'right' : b.length > 3 && near(a, b) ? 'close' : 'wrong'
}

export function guessPoints(level: Level, msLeft: number, msTotal: number) {
  const most = { easy: 50, medium: 100, hard: 150 }[level]
  return Math.round(most * (0.5 + 0.5 * Math.min(1, Math.max(0, msLeft / msTotal))))
}
