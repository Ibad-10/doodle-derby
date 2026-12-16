// node --import ./tools/three-hook.mjs ... : lets ../clay-skin.js (outside this package) resolve `three` from demo/node_modules
import { register } from 'node:module'
import { pathToFileURL } from 'node:url'

const demo = pathToFileURL(new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') + '/').href
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === 'three' || spec.startsWith('three/')) return next(spec, { ...ctx, parentURL: ${JSON.stringify(demo + 'x.mjs')} })
  return next(spec, ctx)
}`))
