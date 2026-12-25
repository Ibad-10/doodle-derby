// The built game and its rooms behind one address, to play on a real phone in the same Wi-Fi.
// node lab/phone/serve.mjs [address] [--offline] : without an address only this laptop can open it.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { build, preview } from '../../web/node_modules/vite/dist/node/index.js'

const host = process.argv.slice(2).find((x) => !x.startsWith('--')) ?? '127.0.0.1', port = 4401, inner = 8790, url = `http://${host}:${port}`
const root = fileURLToPath(new URL('../../web/', import.meta.url)), outDir = fileURLToPath(new URL('./dist/', import.meta.url))
process.env.VITE_ROOMS_URL = url // wins over .env.local
// The real coach, trainer and sculptor. --offline: none of them, and nothing is spent.
if (!process.argv.includes('--offline')) process.env.VITE_API_URL ??= 'https://ibad-10--doodle-derby-web.us-east.modal.run'
process.env.VITE_TEST_COPY = '1'
await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true } })
// The rooms themselves are never open to the network: everything goes through the one address below.
const rooms = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--ip', '127.0.0.1', '--port', `${inner}`, '--var', `ORIGINS:${url}`], {
  cwd: fileURLToPath(new URL('../../rooms/', import.meta.url)), stdio: ['ignore', 'inherit', 'inherit'],
})
rooms.on('exit', (code) => process.exit(code ?? 1))
for (const end of ['SIGINT', 'SIGTERM', 'exit']) process.on(end, () => { rooms.kill(); if (end !== 'exit') process.exit() })
await preview({ root, build: { outDir }, preview: { host, port, strictPort: true, proxy: { '/rooms': { target: `http://127.0.0.1:${inner}`, ws: true } } } })
// Any answer will do: it means that the rooms are awake.
for (let i = 0; !(await fetch(`http://127.0.0.1:${inner}/`).catch(() => 0)); i++) {
  if (i > 60) throw Error('the rooms did not start')
  await new Promise((r) => setTimeout(r, 1000))
}
console.log(`ready ${url}`)
