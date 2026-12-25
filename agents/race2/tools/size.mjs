// Download size of the race's code, built in memory. Run in web/: node ../agents/race2/tools/size.mjs
import { gzipSync } from 'node:zlib'
const { build } = await import(new URL('../../../web/node_modules/vite/dist/node/index.js', import.meta.url))
const out = [await build({ envDir: false, logLevel: 'error', build: { write: false } })].flat().flatMap((b) => b.output)
for (const o of out) if (o.type === 'chunk') { const b = Buffer.from(o.code); if (b.length > 20000) console.log(o.fileName.padEnd(36), b.length, 'bytes', gzipSync(b).length, 'gzip', Object.keys(o.modules).some((m) => m.includes('/course/')) ? '<- race' : '') }
