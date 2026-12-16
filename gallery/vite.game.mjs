// The whole game on fixtures only (no env files, so no API), to check the plugged-in gallery end to end.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const here = fileURLToPath(new URL('.', import.meta.url))
export default {
  root: resolve(here, '../web'),
  envDir: here,
  cacheDir: resolve(here, 'node_modules/.vite-game'),
  server: { port: 5198, strictPort: true },
}
