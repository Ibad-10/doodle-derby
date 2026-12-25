// Puts any saved creature on a road, in the browser: no new training and no change on the server.
// Copy of WORLDS in server/sim.py: change both together.
export const GRIP = {
  sand: { friction: 0.6, drag: 0.6, solref: [0.05, 1] }, ice: { friction: 0.12, drag: 0, solref: [0.02, 1] }, snow: { friction: 0.35, drag: 0.3, solref: [0.04, 1] },
  grass: { friction: 0.9, drag: 0.05, solref: [0.03, 1] }, mud: { friction: 0.45, drag: 1.2, solref: [0.08, 1] }, jelly: { friction: 0.7, drag: 0.8, solref: [0.09, 0.15] },
}
/** Animals saved before a surface existed have no drag for it. A big body has some extra on everything but ice. */
function drags(have) {
  const extra = Math.max(0, (have.sand ?? GRIP.sand.drag) - GRIP.sand.drag)
  return { ...Object.fromEntries(Object.entries(GRIP).map(([world, { drag }]) => [world, drag + (world === 'ice' ? 0 : extra)])), ...have }
}
const GROUND = 'contype="1" conaffinity="2" priority="1" friction="0.6 0.01 0.001"'
// One flat sheet that follows the racer and leans with the road under it. There are no joins to trip over, and it is the
// cheapest shape MuJoCo has. tests/ground.mjs compares it with overlapping boxes and a height field.
const SHEET = `<geom name="ground" type="plane" size="0 0 1" ${GROUND}/>`

/** Swaps the old flat floor and obstacles of a saved race for a road. floor is only for the comparison in tests/ground.mjs. */
export function onRoad({ xml, meta }, road, floor) {
  let mocap = 1
  const bodies = road.obstacles.map((o) => o.parts.map((p, i) => {
    if (p.role !== 'solid') return ''
    mocap++
    return `<body name="o${o.id}_${i}" mocap="true" pos="0 0 -50"><geom type="${p.shape}" size="${p.size.join(' ')}" contype="1" conaffinity="2" friction="0.4 0.01 0.001" solref="0.03 1"/></body>`
  }).join('')).join('')
  // After the creature, so its body numbers never change.
  const added = `<body name="road" mocap="true">${floor ? '' : SHEET}</body>${bodies}${floor ?? ''}</worldbody>`
  return {
    xml: xml.replace(/<geom name="floor\d+"[^>]*\/>/g, '').replace(/<body name="ob\d+".*?<\/body>/g, '').replace('</worldbody>', added),
    meta: { ...meta, drag: drags(meta.drag), obstacles: [], mocap, track: road.surfaces.map((f) => [f.world, f.to - f.from]) },
  }
}

// When nothing was learned for a surface, the gait from the most similar one.
const LIKE = {
  sand: ['sand', 'grass', 'snow', 'mud', 'jelly', 'ice'], mud: ['mud', 'sand', 'snow', 'grass', 'jelly', 'ice'], snow: ['snow', 'sand', 'mud', 'grass', 'ice', 'jelly'],
  ice: ['ice', 'snow', 'mud', 'sand', 'grass', 'jelly'], grass: ['grass', 'sand', 'snow', 'mud', 'jelly', 'ice'], jelly: ['jelly', 'grass', 'sand', 'mud', 'snow', 'ice'],
}
/** Index of the best gear for a surface. */
export function bestGear(gears, world) {
  for (const like of LIKE[world]) { const i = gears.findIndex((g) => g.world === like); if (i >= 0) return i }
  return 0
}
