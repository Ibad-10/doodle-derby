import { defineConfig } from 'vite'

export default defineConfig({
  // the game's fonts and sounds, read-only, for the drawing board test page
  publicDir: '../web/public',
  server: { port: 5311, strictPort: true, open: false, fs: { allow: ['..'] } },
})
