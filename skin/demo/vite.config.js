import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
export default defineConfig({
  // clay-skin.js lives one level up; make its `three` import resolve to this package's copy
  resolve: { alias: { three: here + 'node_modules/three' }, dedupe: ['three'] },
  server: { port: 5299, fs: { allow: ['../..'] } },
  assetsInclude: ['**/*.glb'],
})
