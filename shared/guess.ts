export type Judge = 'right' | 'close' | 'wrong'
export type GuessLevel = 'easy' | 'medium' | 'hard'

const articles = new Set(['a', 'an', 'the'])

function fold(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    // Any alphabet. Marks stay after a letter, where they are vowels in Hindi or Thai, but not after an emoji like ❤️.
    .replace(/[^\p{L}\p{M}\p{N}]+\p{M}*|^\p{M}+/gu, ' ')
    .trim()
}

function singular(word: string) {
  if (word.length <= 3) return word
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y'
  if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1)
  return word
}

function wordsOf(text: string, plurals = true) {
  let words = fold(text).split(' ').filter(Boolean)
  if (plurals) words = words.map(singular)
  while (words.length > 1 && articles.has(words[0])) words.shift()
  return words
}

function formsOf(text: string) {
  const folded = wordsOf(text)
  const raw = wordsOf(text, false)
  return raw.join(' ') === folded.join(' ') ? [folded] : [folded, raw]
}

const synonymGroups = [
  ['rabbit', 'bunny'],
  ['airplane', 'aeroplane', 'plane'],
  ['bicycle', 'bike'],
  ['motorcycle', 'motorbike'],
  ['car', 'automobile'],
  ['cat', 'kitten', 'kitty'],
  ['dog', 'puppy'],
  ['sofa', 'couch'],
  ['firetruck', 'fire engine'],
  ['television', 'tv'],
  ['snowman', 'snow person'],
  ['hamburger', 'burger'],
]
const synonyms = new Map<string, number>()
synonymGroups.forEach((group, id) => {
  for (const item of group) synonyms.set(wordsOf(item).join(' '), id)
})

function editDistance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let x = 1; x <= a.length; x++) {
    let last = row[0]
    row[0] = x
    for (let y = 1; y <= b.length; y++) {
      const old = row[y]
      row[y] = Math.min(row[y] + 1, row[y - 1] + 1, last + (a[x - 1] === b[y - 1] ? 0 : 1))
      last = old
    }
  }
  return row[b.length]
}

function typo(a: string, b: string) {
  const length = Math.max(a.length, b.length)
  if (length < 5) return false
  return editDistance(a, b) <= (length >= 9 ? 2 : 1)
}

function oneWordMissing(short: string[], long: string[]) {
  if (long.length - short.length !== 1 || long.length < 2) return false
  let at = 0
  for (const word of long) if (word === short[at]) at++
  return at === short.length
}

export function judge(guess: string, answer: string): Judge {
  const mineForms = formsOf(guess)
  const truthForms = formsOf(answer)
  if (!mineForms[0].length || !truthForms[0].length) return 'wrong'
  const guessText = mineForms[0].join(' ')
  const answerText = truthForms[0].join(' ')
  for (const mine of mineForms)
    for (const truth of truthForms)
      if (mine.join(' ') === truth.join(' ') || mine.join('') === truth.join('')) return 'right'
  const sameSynonym = synonyms.get(guessText) !== undefined && synonyms.get(guessText) === synonyms.get(answerText)
  if (sameSynonym) return 'right'

  for (const mine of mineForms)
    for (const truth of truthForms) {
      if (mine.length === truth.length) {
        let different = 0
        let near = true
        for (let i = 0; i < mine.length; i++) {
          if (mine[i] === truth[i]) continue
          different++
          near &&= typo(mine[i], truth[i])
        }
        if (different && near) return 'close'
      }
      if (typo(mine.join(''), truth.join(''))) return 'close'
      if (oneWordMissing(mine, truth) || oneWordMissing(truth, mine)) return 'close'
    }
  return 'wrong'
}

/** Guess the Doodle gets harder: the tenth doodle has 70% of the first one's time, and the last ones show no letters. */
export const pace = (index: number) => 1 - Math.min(9, index) / 30
/** When a letter is shown, as part of the time. */
export const hintTimes = (index: number) => (index < 4 ? [0.6, 0.8] : index < 7 ? [0.8] : [])

export function levelOf(confidence: number): GuessLevel {
  if (confidence >= 0.75) return 'easy'
  if (confidence >= 0.4) return 'medium'
  return 'hard'
}

export function guessPoints(level: GuessLevel, msLeft: number, msTotal: number) {
  const full = { easy: 50, medium: 100, hard: 150 }[level]
  const share = msTotal > 0 ? Math.min(1, Math.max(0, msLeft / msTotal)) : 0
  return Math.round(full * (0.5 + 0.5 * share))
}
