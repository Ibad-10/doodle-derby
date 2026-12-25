// The saved computer animals, one of each, with every gear found in any rivals-*.json. Shared by the course tests.
import { readdirSync, readFileSync } from 'node:fs'
const dir = new URL('../web/public/fixtures/', import.meta.url), found = new Map()
for (const f of readdirSync(dir).filter((f) => f.startsWith('rivals-')).sort()) for (const c of JSON.parse(readFileSync(new URL(f, dir)))) {
  const have = found.get(c.name) ?? { ...c, gears: [] }
  for (const g of c.gears) if (!have.gears.some((x) => x.world === g.world)) have.gears.push(g)
  found.set(c.name, have)
}
export const bots = [...found.values()]
