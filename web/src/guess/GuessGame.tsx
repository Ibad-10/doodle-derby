import { useEffect, useState } from 'react'
import { title } from '../game'
import { judge, guessPoints, type GuessLevel } from '../../../shared/guess'
import { GuessRound } from './GuessRound'
import type { FixtureDoodle, GuessFixture } from './types'

const durations: Record<GuessLevel, number> = { easy: 16000, medium: 18000, hard: 20000 }
const wanted: [GuessLevel, number][] = [['easy', 3], ['medium', 4], ['hard', 3]]

function shuffle<T>(list: T[]) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function take(levels: FixtureDoodle[], level: GuessLevel, count: number) {
  const picked: FixtureDoodle[] = []
  const answers = new Set<string>()
  for (const doodle of shuffle(levels.filter((item) => item.level === level))) {
    if (answers.has(doodle.answer)) continue
    answers.add(doodle.answer)
    picked.push(doodle)
    if (picked.length === count) break
  }
  return picked
}

function makeRounds(doodles: FixtureDoodle[]) {
  const rounds = wanted.flatMap(([level, count]) => take(doodles, level, count))
  for (const doodle of shuffle(doodles)) {
    if (rounds.length >= 10) break
    if (!rounds.some((item) => item.answer === doodle.answer)) rounds.push(doodle)
  }
  return rounds.slice(0, 10)
}

export function GuessGame({ onExit, onRace }: { onExit: () => void; onRace: () => void }) {
  const [fixture, setFixture] = useState<GuessFixture>()
  const [rounds, setRounds] = useState<FixtureDoodle[]>([])
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const [index, setIndex] = useState(0)
  const [startedAt, setStartedAt] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [best, setBest] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [lastPoints, setLastPoints] = useState(0)
  const [reveal, setReveal] = useState(false)
  const [finished, setFinished] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let off = false
    setFailed(false)
    fetch('/fixtures/guess.json')
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.json() as Promise<GuessFixture>
      })
      .then((data) => {
        if (off) return
        if (!Array.isArray(data.doodles) || data.doodles.length < 10) throw new Error('not enough doodles')
        const chosen = makeRounds(data.doodles)
        setFixture(data)
        setRounds(chosen)
        setStartedAt(Date.now())
      })
      .catch(() => {
        if (!off) setFailed(true)
      })
    return () => {
      off = true
    }
  }, [attempt])

  const doodle = rounds[index]
  const duration = doodle ? durations[doodle.level] : 1
  const endsAt = startedAt + duration

  useEffect(() => {
    if (!doodle || reveal || finished || !startedAt) return
    const id = setTimeout(
      () => {
        setStreak(0)
        setLastPoints(0)
        setReveal(true)
      },
      Math.max(0, endsAt - Date.now()),
    )
    return () => clearTimeout(id)
  }, [doodle, reveal, finished, startedAt, endsAt])

  useEffect(() => {
    if (!reveal || finished) return
    const id = setTimeout(() => {
      if (index + 1 >= rounds.length) {
        setFinished(true)
        return
      }
      setIndex(index + 1)
      setStartedAt(Date.now())
      setReveal(false)
    }, 2300)
    return () => clearTimeout(id)
  }, [reveal, finished, index, rounds.length])

  function restart() {
    if (!fixture) return
    setRounds(makeRounds(fixture.doodles))
    setIndex(0)
    setStartedAt(Date.now())
    setScore(0)
    setStreak(0)
    setBest(0)
    setCorrect(0)
    setLastPoints(0)
    setReveal(false)
    setFinished(false)
    setCopied(false)
  }

  function answer(text: string) {
    if (!doodle || reveal || finished) return 'wrong' as const
    const verdict = judge(text, doodle.answer)
    if (verdict === 'right') {
      const points = guessPoints(doodle.level, endsAt - Date.now(), duration)
      const nextStreak = streak + 1
      setScore((n) => n + points)
      setCorrect((n) => n + 1)
      setStreak(nextStreak)
      setBest((n) => Math.max(n, nextStreak))
      setLastPoints(points)
      setReveal(true)
    }
    return verdict
  }

  if (!rounds.length) {
    return (
      <main className="guess-game guess-empty">
        <div className="paper guess-paper">
          {failed ? (
            <>
              <h1>The doodle box is stuck</h1>
              <p>Check your connection and try again.</p>
              <button onClick={() => retry((n) => n + 1)}>Try again</button>
            </>
          ) : (
            <>
              <h1>Sharpening crayons…</h1>
              <p>Opening the doodle box.</p>
            </>
          )}
        </div>
      </main>
    )
  }

  if (finished) {
    const share = `${title} guess run: ${correct}/10 right, ${score} points, best streak ${best}.`
    return (
      <main className="guess-game guess-empty">
        <div className="paper guess-paper guess-finish">
          <small>all ten doodles are done</small>
          <h1>{score} points!</h1>
          <p>
            You guessed {correct} of 10. Best streak: {best}.
          </p>
          <div className="guess-share" aria-label="Share text">
            {share}
          </div>
          <div className="guess-actions">
            <button
              onClick={() => {
                setCopied(false)
                void navigator.clipboard
                  ?.writeText(share)
                  .then(() => setCopied(true))
                  .catch(() => {})
              }}
            >
              {copied ? 'Copied!' : 'Copy share text'}
            </button>
            <button onClick={onRace}>Now draw your own and race it</button>
            <button onClick={restart}>Play again</button>
            <button onClick={onExit}>Exit</button>
          </div>
          {fixture && (
            <a className="guess-credit" href={fixture.source} target="_blank" rel="noreferrer">
              Doodles: {fixture.credit}, {fixture.license}
            </a>
          )}
        </div>
      </main>
    )
  }

  return (
    <main className="guess-game">
      <div className="guess-solo-top">
        <button onClick={onExit}>Exit</button>
        <span>
          Score <b>{score}</b>
        </span>
        <span>
          Streak <b>{streak}</b>
        </span>
      </div>
      {lastPoints > 0 && reveal && <div className="guess-points">+{lastPoints}</div>}
      <GuessRound
        key={index}
        doodle={{
          artist: 'quickdraw',
          hint: doodle.answer.replace(/\S/g, '_'),
          strokes: doodle.strokes,
          startsAt: startedAt,
          endsAt,
          index,
          of: rounds.length,
          solved: [],
          answer: reveal ? doodle.answer : undefined,
          level: doodle.level,
        }}
        now={Date.now()}
        onGuess={answer}
        feed={[]}
        solved={[]}
        mine={false}
      />
      {fixture && (
        <a className="guess-credit in-game" href={fixture.source} target="_blank" rel="noreferrer">
          Doodles: {fixture.credit}, {fixture.license}
        </a>
      )}
    </main>
  )
}
