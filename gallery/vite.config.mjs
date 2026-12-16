// Stand-alone dev page for the gallery: npx vite --config ../gallery/vite.config.mjs (run from ../web).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const here = fileURLToPath(new URL('.', import.meta.url))
const web = resolve(here, '../web')

export default {
  root: here,
  envDir: here,
  publicDir: resolve(web, 'public'),
  cacheDir: resolve(here, 'node_modules/.vite'),
  resolve: {
    alias: [{ find: /^(react|react-dom)(\/.*)?$/, replacement: resolve(web, 'node_modules') + '/$1$2' }],
  },
  server: { port: 5199, strictPort: true, fs: { allow: [resolve(here, '..')] } },
}
