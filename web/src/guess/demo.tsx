import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame } from '@react-three/fiber'
import { useReducedMotion } from 'motion/react'
import type { Group } from 'three'
import { title } from '../game'
import { judge } from '../../../shared/guess'
import { GuessGame } from './GuessGame'
import { GuessRound } from './GuessRound'
import type { FixtureDoodle, GuessFixture, GuessFeedItem } from './types'
import '../style.css'

document.title = `${title} — Guess the Doodle`
document.body.classList.add('guess-demo-page')

function RollingWorld() {
  const group = useRef<Group>(null!)
  useFrame((state, delta) => {
    group.current.rotation.y += delta * 0.08
    group.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.12 - 1.2
  })
  return (
    <group ref={group}>
      {Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2
        const radius = 7 + (i % 4)
        const height = 1.5 + (i % 5) * 0.55
        return (
          <mesh key={i} position={[Math.cos(angle) * radius, height / 2 - 0.8, Math.sin(angle) * radius]} rotation={[0, angle, 0]}>
            <coneGeometry args={[1.1 + (i % 3) * 0.35, height, 5]} />
            <meshStandardMaterial color={['#176052', '#2482cd', '#f0b64f', '#df3c39'][i % 4]} roughness={0.9} />
          </mesh>
        )
      })}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.85, 0]}>
        <circleGeometry args={[15, 48]} />
        <meshStandardMaterial color="#f4d99c" roughness={1} />
      </mesh>
    </group>
  )
}

function Backdrop() {
  const reduced = useReducedMotion()
  return (
    <Canvas className="guess-backdrop" camera={{ position: [0, 4.3, 10], fov: 48 }} frameloop={reduced ? 'never' : 'always'}>
      <color attach="background" args={['#4586ae']} />
      <fog attach="fog" args={['#4586ae', 8, 21]} />
      <ambientLight intensity={1.3} />
      <directionalLight position={[4, 8, 5]} intensity={2.1} />
      <RollingWorld />
    </Canvas>
  )
}

const sampleFeed: GuessFeedItem[] = [
  { player: 'Mina', text: 'fish' },
  { player: 'Bo', text: 'shark?', close: true },
  { player: 'Pip', text: 'whale' },
  { player: 'Mina', text: '', right: true },
]

function LayerSample() {
  const [doodle, setDoodle] = useState<FixtureDoodle>()
  const [startedAt] = useState(Date.now())
  const [feedCount, setFeedCount] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  useEffect(() => {
    let off = false
    fetch('/fixtures/guess.json')
      .then((res) => res.json() as Promise<GuessFixture>)
      .then((data) => {
        if (!off) setDoodle(data.doodles.find((item) => item.answer === 'shark') ?? data.doodles[0])
      })
      .catch(() => {})
    return () => {
      off = true
    }
  }, [])
  useEffect(() => {
    const id = setInterval(() => setFeedCount((n) => Math.min(sampleFeed.length, n + 1)), 2100)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    const id = setTimeout(() => setShowAnswer(true), 21000)
    return () => clearTimeout(id)
  }, [])
  if (!doodle) return null
  return (
    <div className="guess-demo-layer">
      <Backdrop />
      <GuessRound
        doodle={{
          artist: 'sample',
          hint: doodle.answer.replace(/\S/g, '_'),
          strokes: doodle.strokes,
          startsAt: startedAt,
          endsAt: startedAt + 20000,
          index: 0,
          of: 1,
          solved: sampleFeed.slice(0, feedCount).filter((item) => item.right).map((item) => item.player),
          answer: showAnswer ? doodle.answer : undefined,
          level: doodle.level,
        }}
        now={Date.now()}
        onGuess={(text) => judge(text, doodle.answer)}
        feed={sampleFeed.slice(0, feedCount)}
        solved={sampleFeed.slice(0, feedCount).filter((item) => item.right).map((item) => item.player)}
        mine={false}
      />
    </div>
  )
}

function Demo() {
  const [view, setView] = useState<'play' | 'layer'>('play')
  return (
    <>
      <nav className="guess-demo-nav" aria-label="Guess demos">
        <button aria-pressed={view === 'play'} onClick={() => setView('play')}>
          Play solo
        </button>
        <button aria-pressed={view === 'layer'} onClick={() => setView('layer')}>
          3D layer sample
        </button>
      </nav>
      {view === 'play' ? (
        <GuessGame
          onExit={() => {
            window.location.href = '/'
          }}
          onRace={() => {
            window.location.href = '/'
          }}
        />
      ) : (
        <LayerSample />
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<Demo />)
