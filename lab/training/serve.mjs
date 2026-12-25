import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'

// Only serve the prototype and the game files it imports.
const allowed = new Set([
  'index.html','camp.css','camp.mjs','replay.mjs','toy.mjs','valley.mjs',
  '../../web/public/favicon.svg',
  ...['workshop','rivals-lake'].map(name => `../../web/public/fixtures/${name}.json`),
  ...['lilita.ttf','patrick.ttf','click_001.ogg','confirmation_001.ogg','bong_001.ogg'].map(file => `../../web/public/assets/${file}`),
  ...['build/three.module.js','build/three.core.js','examples/jsm/geometries/RoundedBoxGeometry.js',
    'examples/jsm/utils/BufferGeometryUtils.js'].map(file => `../../web/node_modules/three/${file}`)
].map(file => new URL(file,import.meta.url).href))
const types = {'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.ttf':'font/ttf','.ogg':'audio/ogg'}

export function serve(port) {
  const server = createServer(async (req,res) => {
    const path = new URL(req.url,'http://localhost').pathname
    const name = path.startsWith('/web/') ? '../..'+path : path === '/' ? 'index.html' : '.'+path
    const file = new URL(name,import.meta.url)
    if (!allowed.has(file.href)) return res.writeHead(404).end()
    try {
      const data = await readFile(file)
      res.writeHead(200,{'Content-Type':types[extname(name)]}).end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
  return new Promise(resolve => server.listen(port,'127.0.0.1',() => resolve(server)))
}

if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = await serve(4178)
  console.log(`Training Camp: http://127.0.0.1:${server.address().port}/`)
}
