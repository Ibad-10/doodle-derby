import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { title } from '../game'
import { Credits } from '../Credits'
import { GuessGame } from './GuessGame'
import { World } from './GuessStage'

document.title = `${title} - Guess the Doodle`
const five = new URLSearchParams(location.search).get('room') === '5'

function Demo() {
  const [menu, setMenu] = useState(location.hash === '#title' || location.hash === '#credits')
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const change = () => {
      setHash(location.hash)
      if (location.hash !== '#credits') setMenu(location.hash === '#title')
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if (!menu) return <GuessGame five={five} onExit={() => { location.hash = 'title' }} onRace={() => location.assign('/')}/>
  if (hash === '#credits') return <Credits onBack={() => { location.hash = 'title' }}/>
  return <main className="g-stage g-menu"><World/><section>
    <p>{title}</p><h1>Guess the Doodle</h1>
    <p>Ten doodles. Guess early to beat the robot!</p>
    <button className="g-gold" onClick={() => { location.hash = '' }}>Play</button>
    <div className="g-actions"><a href="/">Back to the race</a><a href="#credits">Credits</a></div>
  </section></main>
}

createRoot(document.getElementById('root')!).render(<Demo />)
