import { useState } from 'react'
import { CODE, NAME_MAX } from '../../../shared/protocol'
import { title } from '../game'
import type { Scene } from './fake'

export function Skater() {
  return <svg viewBox="0 0 320 215" aria-hidden className="skater">
    <defs>
      {[
        ['coat', '#446886', '#12243d'], ['berry', '#ff775c', '#b01e37'],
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
        <path d="M169 108Q130 94 99 113T42 99M172 114Q120 90 89 87" fill="none" stroke="#df303d" strokeWidth="19"/>
        <path d="M159 80q43 41 82 30" fill="none" stroke="url(#berry)" strokeWidth="21"/>
        <path d="M167 111C115 88 90 103 76 122S137 166 167 111" fill="url(#coat)"/>
        <ellipse cx="203" cy="80" rx="6" ry="9" fill="#142339"/><ellipse cx="233" cy="78" rx="5" ry="8" fill="#142339"/>
        <circle cx="205" cy="77" r="2" fill="white"/><circle cx="235" cy="75" r="2" fill="white"/>
        <ellipse cx="193" cy="94" rx="10" ry="5" fill="#fa9a83"/>
        <path d="M213 92q8-14 34-1q5 7-25 9q-13 0-9-8" fill="url(#beak)"/>
        <path d="M150 68Q144 2 202 13Q232 18 241 43Z" fill="url(#berry)"/>
        <path d="M149 68q36-26 92-25" fill="none" stroke="url(#beak)" strokeWidth="18"/>
        <circle cx="155" cy="21" r="16" fill="url(#tummy)"/>
      </g>
      <path d="M87 184q182 21 199-15" fill="none" stroke="#b01e37" strokeWidth="10"/>
      <path d="M87 179q182 21 199-15" fill="none" stroke="#ffe273" strokeWidth="6"/>
    </g>
  </svg>
}

export function Title({ play, enter, help, parade, invite }: {
  play: () => void; enter: (scene: Scene, name: string, code: string) => void
  help: () => void; parade: () => void; invite: string | null
}) {
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('derby-name')?.slice(0, NAME_MAX) ?? '' } catch { return '' }
  })
  const [code, setCode] = useState(invite?.toUpperCase() ?? '')
  const [join, setJoin] = useState(invite !== null)
  const [error, warn] = useState('')
  function room(create = false) {
    if (!create && !CODE.test(code)) return warn('Use four letters. Skip I and O.')
    enter(create ? 'lobby' : code === 'FULL' ? 'full' : code === 'WXYZ' ? 'guest' : 'wrong',
      name.trim() || 'Sprout', create ? 'WXYZ' : code)
  }
  return <main className="lineup">
    <div className="bill">
      <h1>{title.split(' ').map((word, i) => <span key={i}>{word} </span>)}</h1>
      <button className="skate" aria-label="Watch the parade" onClick={parade}><Skater/></button>
    </div>
    <form className="ticket paper" onSubmit={e => { e.preventDefault(); if (join) room(); else play() }}>
      <h2>{join ? 'Join a room' : 'Draw it. Race it!'}</h2>
      <label>Your name<input autoComplete="nickname" maxLength={NAME_MAX} value={name} placeholder="Sprout"
        onChange={e => {
          setName(e.target.value)
          try { localStorage.setItem('derby-name', e.target.value) } catch { /* Private browsing */ }
        }}/></label>
      {join ? <>
        <label>Room code<input className="code-entry" maxLength={4} autoCapitalize="characters" value={code}
          onChange={e => { warn(''); setCode(e.target.value.toUpperCase().trim()) }}/></label>
        {error && <small role="alert">{error}</small>}
        <button className="big">Join room</button>
        <button type="button" className="link" onClick={() => {
          setJoin(false); warn(''); history.replaceState(null, '', location.pathname)
        }}>Back</button>
      </> : <>
        <button className="big">Play now</button>
        <div className="pair">
          <button type="button" className="honey" onClick={() => room(true)}>Create room</button>
          <button type="button" className="honey" onClick={() => setJoin(true)}>Join with code</button>
        </div>
        <div className="pair tear">
          <button type="button" className="link" onClick={() => enter('guess', name || 'Sprout', '')}>Guess the Doodle</button>
          <button type="button" className="link" onClick={help}>How to play</button>
        </div>
      </>}
    </form>
  </main>
}
