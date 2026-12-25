import { lazy, Suspense, useState } from 'react'
import { CODE, NAME_MAX } from '../../../shared/protocol'
import { title } from '../game'
import { Recovery } from '../Recovery'
import Parade from '../stage/Parade'
import type { Scene } from './fake'

export function Skater() {
  return <svg viewBox="0 0 320 215" aria-hidden className="skater">
    <defs>
      {[
        ['coat', '#446886', '#12243d'], ['scarf', '#54decb', '#006454'],
        ['beak', '#ffdd64', '#ef7629'], ['tummy', '#fffef0', '#e7cda9'],
      ].map(([id, from, to]) => <radialGradient key={id} id={id} cx=".38" cy=".25" r=".76">
        <stop stopColor={from}/><stop offset="1" stopColor={to}/>
      </radialGradient>)}
      <pattern id="checks" width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="#fff7de"/><path fill="#153853" d="M0 0h12v12H0zM12 12h12v12H12z"/>
      </pattern>
    </defs>
    <ellipse cx="172" cy="198" rx="110" ry="8" fill="#154968" opacity=".29"/>
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M28 177h54m-28-15h31m-13 26h34" stroke="white" strokeWidth="6"/>
      <g transform="rotate(-17 119 133)">
        <path d="M119 133V14" stroke="#9b552c" strokeWidth="7"/>
        <path d="M119 16Q78 2 48 20v48q42-16 71-4Z" fill="url(#checks)" stroke="#fff2cc" strokeWidth="3"/>
      </g>
      <g transform="rotate(11 174 125)">
        <path d="M130 161Q59 197 84 159l28-23M195 163q65-46 55-9l-30 30" fill="url(#beak)"/>
        <path d="M96 123Q105 67 159 64Q181 10 232 49C275 84 249 161 192 176Q96 191 96 123" fill="url(#coat)"/>
        <path d="M180 85q7-43 36-19q21-16 27 18q11 55-46 80q-63 25-81-26Z" fill="url(#tummy)"/>
        <path d="M169 108Q130 94 99 113T42 99M172 114Q120 90 89 87" fill="none" stroke="#008a80" strokeWidth="19"/>
        <path d="M159 80q43 41 82 30" fill="none" stroke="url(#scarf)" strokeWidth="21"/>
        <path d="M167 111C115 88 90 103 76 122S137 166 167 111" fill="url(#coat)"/>
        <ellipse cx="203" cy="80" rx="6" ry="9" fill="#142339"/><ellipse cx="233" cy="78" rx="5" ry="8" fill="#142339"/>
        <circle cx="205" cy="77" r="2" fill="white"/><circle cx="235" cy="75" r="2" fill="white"/>
        <ellipse cx="193" cy="94" rx="10" ry="5" fill="#fa9a83"/>
        <path d="M213 92q8-14 34-1q5 7-25 9q-13 0-9-8" fill="url(#beak)"/>
        <path d="M157 69Q184 31 257 49" fill="none" stroke="url(#beak)" strokeWidth="13"/>
      </g>
      <path d="M87 184q182 21 199-15" fill="none" stroke="#b01e37" strokeWidth="10"/>
      <path d="M87 179q182 21 199-15" fill="none" stroke="#ffe273" strokeWidth="6"/>
    </g>
  </svg>
}

const Leaders = lazy(async () => ({ default: (await import('../guess/Leaders')).Leaders }))

export function Title({ play, enter, help, invite, world }: {
  play: () => void; enter: (scene: Scene, name: string, code: string) => void
  help: () => void; invite: string | null; world?: 'desert' | 'mountain'
}) {
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('derby-name')?.slice(0, NAME_MAX) ?? '' } catch { return '' }
  })
  const [code, setCode] = useState(invite?.toUpperCase() ?? '')
  const [form, setForm] = useState(invite !== null ? 'join' : '')
  const join = form === 'join'
  const [error, warn] = useState('')
  function room(create = false) {
    if (!create && !CODE.test(code)) return warn('Use four letters. Skip I and O.')
    enter(create ? 'lobby' : 'guest', name.trim() || 'Sprout', create ? '' : code)
  }
  return <main className="lineup">
    <Parade world={world}/>
    <h1 aria-label={title}>{title.split(' ').map((word,i) => <span key={i} aria-hidden>
      {Array.from(word,(letter,j)=><i key={j} style={{rotate:`${j%2?4:-4}deg`}}>{letter}</i>)}
    </span>)}</h1>
    <div className="start-keys">
      <button className="sun-key" aria-label="Play now" onClick={play}>
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden><path fill="currentColor" d="M6 3Q6 0 10 2L29 14Q32 16 29 18L10 30Q6 32 6 28Z"/></svg>
        Play
      </button>
      <button className="sea-key" onClick={()=>setForm('create')}>Create room</button>
      <button className="sea-key" onClick={()=>setForm('join')}>Join</button>
      <div className="more-keys">
      <button className="guess-key" onClick={() => enter('guess', name || 'Sprout', '')}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden>
          <path d="M3 21l1-5L18 2l4 4-14 14zM15 5l4 4"/></svg>Guess the Doodle
      </button>
      <button className="board-key" onClick={() => setForm('board')}>Leaderboard</button>
      <button className="help-key" aria-label="How to play" onClick={help}><span>How to play</span></button>
      </div>
    </div>
    {form === 'board' && <dialog className="stage-dialog" aria-label="Leaderboard" ref={node=>{ if(node&&!node.open)node.showModal() }} onCancel={()=>setForm('')}>
      <h2>Best guessers</h2>
      <Recovery fallback={<p>Could not open the leaderboard.</p>}><Suspense fallback={<p>Looking...</p>}><Leaders race/></Suspense></Recovery>
      <button className="sea-key" onClick={()=>setForm('')}>Close</button>
    </dialog>}
    {form && form !== 'board' && <dialog className="stage-dialog" ref={node=>{ if(node&&!node.open)node.showModal() }} onCancel={()=>setForm('')}>
    <form className="ticket" onSubmit={e => { e.preventDefault(); room(!join) }}>
      <h2>{join ? 'Join a room' : 'Create a room'}</h2>
      <label>Your name<input autoComplete="nickname" maxLength={NAME_MAX} value={name} placeholder="Sprout"
        onChange={e => {
          setName(e.target.value)
          try { localStorage.setItem('derby-name', e.target.value) } catch { /* Private browsing */ }
        }}/></label>
      {join && <>
        <label>Room code<input className="code-entry" maxLength={4} autoCapitalize="characters" value={code}
          onChange={e => { warn(''); setCode(e.target.value.toUpperCase().trim()) }}/></label>
        {error && <small role="alert">{error}</small>}
      </>}
      <button className="sun-key">{join?'Join room':'Create room'}</button>
      <button type="button" className="link" onClick={() => {
        setForm(''); warn(''); if (invite!==null) history.replaceState(null, '', location.pathname)
      }}>Back</button>
    </form></dialog>}
  </main>
}
