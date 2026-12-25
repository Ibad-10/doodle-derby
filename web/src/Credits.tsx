import { useEffect, useRef } from 'react'
import course from '../../CREDITS.md?raw'
import { title } from './game'
import './credits.css'

const art = course.split('\n').filter(line => line.startsWith('| `'))
const license = course.split('```')[1]?.trim()

export function Credits({ onBack }: { onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => { back.current?.focus() }, [])
  return <main className="game-credits">
    <article>
      <header>
        <button ref={back} onClick={onBack}>Back</button>
        <h1>Credits</h1>
        <p>{title}</p>
      </header>
      <h2>Doodles</h2>
      <p>Players drew these for Google&rsquo;s <a href="https://github.com/googlecreativelab/quickdraw-dataset">Quick, Draw!</a>
        {' '} We resized and replayed their strokes and grouped the drawings by difficulty. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
      <h2>Clay and scenery</h2>
      <p>Clay pictures: <a href="https://huggingface.co/black-forest-labs/FLUX.2-klein-4B">FLUX.2 klein 4B</a> (Apache 2.0).
        Models: <a href="https://github.com/Stability-AI/stable-fast-3d">Stable Fast 3D</a> (Stability AI Community License)
        and <a href="https://github.com/VAST-AI-Research/TripoSR">TripoSR</a> (MIT). Powered by Stability AI.</p>
      <p>Kenney&rsquo;s <a href="https://opengameart.org/content/holiday-kit">Holiday Kit 2.0</a>: snow trees, hat, present, lantern, fence, snow pile and colour map.
        Poly Haven: <a href="https://polyhaven.com/a/christmas_photo_studio_01">Christmas Photo Studio 01</a> lighting and
        512 px normal maps for <a href="https://polyhaven.com/a/snow_02">Snow 02</a>, <a href="https://polyhaven.com/a/sand_01">Sand 01</a>, <a href="https://polyhaven.com/a/leafy_grass">Leafy Grass</a> and <a href="https://polyhaven.com/a/brown_mud_03">Brown Mud 03</a>.
        All <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>.</p>
      <details><summary>Original course art</summary>
        <p>The game builds the two courses from our track sketches, with original meshes and textures. The tour uses our rabbit and bear models.</p>
        <ul>{art.map(row => <li key={row}>{row.split('|')[2].trim()}</li>)}</ul>
      </details>
      <h2>Lettering</h2>
      <p><a href="https://github.com/google/fonts/tree/main/ofl/lilitaone">Lilita One</a> (<a href="/assets/lilitaone-OFL.txt">SIL OFL 1.1</a>) and <a href="https://github.com/google/fonts/tree/main/ofl/patrickhand">Patrick Hand</a> (<a href="/assets/patrickhand-OFL.txt">SIL OFL 1.1</a>).</p>
      <h2>Sound and music</h2>
      <p>Clicks, confirmations, closes and bongs: Kenney&rsquo;s <a href="https://opengameart.org/content/interface-sounds">Interface Sounds 1.0</a> (CC0).
        Voices and animal calls: <a href="https://elevenlabs.io/terms-of-use">ElevenLabs</a>. The game synthesizes the streak notes and other effects.</p>
      <p>Music by MintoDog: <a href="https://opengameart.org/content/sunny-city">Sunny City</a> and <a href="https://opengameart.org/content/joyful-jungle">Joyful Jungle</a> (CC0).</p>
      <h2>Code</h2>
      <p><a href="https://github.com/terminum-labs/boris-bikes">Boris Bikes</a> provided the adaptive frame timing in <code>follow.ts</code>.
        Its lighting notes inspired the haze and colour treatment. Drawing strokes use <a href="https://github.com/steveruizok/perfect-freehand">perfect-freehand</a> (MIT).</p>
      <details><summary>Boris Bikes MIT licence</summary><pre>{license}</pre></details>
    </article>
  </main>
}

export default Credits
