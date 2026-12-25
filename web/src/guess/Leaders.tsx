import { useEffect, useRef, useState } from 'react'
import type { BoardRow, GuessBoard } from '../../../shared/board'
import { NAME_MAX } from '../../../shared/protocol'
import { today } from '../../../shared/worlds'
import { api, request } from '../game'
import './leaders.css'

const url = (import.meta.env.VITE_ROOMS_URL ?? '').replace(/\/$/, '') + '/rooms/board'
const fresh = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('')
function player() {
  try {
    let id = localStorage.getItem('derby-board')
    if (!id) localStorage.setItem('derby-board', id = fresh)
    return id
  } catch { return fresh }
}
class BadName extends Error {}
async function board(points?: number, name?: string): Promise<GuessBoard> {
  const id = player(), res = await fetch(name ? url : `${url}?id=${id}&points=${points ?? 0}`, { signal: AbortSignal.timeout(8000),
    ...(name && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, name, points }) }) })
  if (res.status === 422) throw new BadName()
  if (!res.ok) throw Error(String(res.status))
  return res.json()
}
const Rows = ({ rows, empty }: { rows: { rank: number; name: string; score: string; you?: boolean }[]; empty: string }) => rows.length ?
  <ol>{rows.map((x,i) => <li key={i} aria-current={x.you}><i>{x.rank}</i><span>{x.name}</span><b>{x.score}</b></li>)}</ol> : <p>{empty}</p>
const line = (x: BoardRow) => ({ ...x, score: String(x.points) })

/** The best guessers. With `points`, the player can put this game on the board. race: also shows the race of the day. */
export function Leaders({ points = 0, called, race = false }: { points?: number; called?: string; race?: boolean }) {
  const [data, set] = useState<GuessBoard>()
  const [state, say] = useState<'' | 'failed' | 'name' | 'sending' | 'sent'>('')
  const [tab, open] = useState<'today' | 'week' | 'race'>('today')
  const [times, setTimes] = useState<{ rank: number; name: string; score: string }[]>()
  const [name, setName] = useState(() => { try { return called ?? localStorage.getItem('derby-name')?.slice(0, NAME_MAX) ?? '' } catch { return '' } })
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    board(points).then(x => { if (alive.current) set(old => old ?? x) }, () => { if (alive.current) say(s => s || 'failed') })
    return () => { alive.current = false }
  }, [])
  useEffect(() => {
    if (tab !== 'race' || times) return
    request<{ today: { rank: number; nickname: string; time: number }[] }>(`${api}/leaderboard?day=${today()}`)
      .then(x => x.today.map(r => ({ rank: r.rank, name: String(r.nickname), score: r.time.toFixed(2) + 's' })), () => [])
      .then(x => { if (alive.current) setTimes(x) })
  }, [tab, times])
  async function send(e: { preventDefault(): void }) {
    e.preventDefault()
    say('sending')
    try { localStorage.setItem('derby-name', name) } catch { /* Private browsing */ }
    try { const x = await board(points, name); if (alive.current) { set(x); say('sent'); open('today') } }
    catch (error) { if (alive.current) say(error instanceof BadName ? 'name' : 'failed') }
  }
  const would = data?.would, you = data?.you, better = you && you.points >= points // an earlier game counts, not this one
  const place = state === 'sent' || better ? you?.rank : would?.rank
  return <div className="leaders" role="region" aria-label="Leaderboard">
    {points > 0 && place && <div className="leader-place" role="status">
      <b>#{place}</b><span>{state === 'sent' ? 'You are on the board today!' : better ? `Your best today is ${you.points}.` : 'in the world today'}
        {better && state !== 'sent' ? null : would?.next ? <small>{would.next.points - points + 1} more points to pass {would.next.name}</small> : <small>Nobody is ahead of you!</small>}</span>
    </div>}
    {points > 0 && !better && state !== 'sent' && <form onSubmit={send}>
      <input aria-label="Your name" autoComplete="nickname" maxLength={NAME_MAX} value={name} placeholder="Your name" onChange={e => setName(e.target.value)}/>
      <button disabled={state === 'sending' || !name.trim()}>Add my score</button>
    </form>}
    {state === 'name' && <p role="alert">Pick another name.</p>}
    <div className="leader-tabs">
      <button aria-pressed={tab === 'today'} onClick={() => open('today')}>Today</button>
      <button aria-pressed={tab === 'week'} onClick={() => open('week')}>This week</button>
      {race && <button aria-pressed={tab === 'race'} onClick={() => open('race')}>Today’s race</button>}
    </div>
    {tab === 'race' ? times ? <Rows rows={times} empty="No times yet today."/> : <p>Looking...</p>
      : data ? <>
        <Rows rows={data[tab].map(line)} empty="Nobody yet. Be the first!"/>
        {tab === 'today' && you && !data.today.some(x => x.you) && <ol start={you.rank}><li aria-current><i>{you.rank}</i><span>You</span><b>{you.points}</b></li></ol>}
        {tab === 'today' && data.players > 10 && <p>{data.players} players today</p>}
      </>
      : <p>{state === 'failed' ? 'Could not reach the leaderboard.' : 'Looking...'}</p>}
    {data && state === 'failed' && <p role="alert">That did not work. Try again.</p>}
  </div>
}
