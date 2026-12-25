// Which world a course is raced in, and riddles that are true there. Every riddle must fit any random course of its world.
export type World = 'desert' | 'mountain'

/** The world that suits the ground a creature was trained for. */
export function worldFor(track: [string, number][]): World {
  const cold = track.reduce((sum, [ground, metres]) => sum + (ground === 'snow' || ground === 'ice' ? metres : -metres), 0)
  return cold > 0 ? 'mountain' : 'desert'
}
/** The ground in each world, as the course draws it. */
export const GROUND: Record<World, string[]> = { desert: ['sand', 'mud'], mountain: ['snow', 'ice'] }

/** Days since 1970, in UTC. Everybody gets the same riddle and the same road on one day, so their times can be compared. server/app.py counts the same way. */
export const today = (now = Date.now()) => Math.floor(now / 864e5)
/** Their turns. No world comes two days running once each has its own. */
export const TURNS = ['lake', 'peak', 'garden', 'ridge', 'party', 'village']

/** Three for each of a world's three courses, then a spare. */
export const RIDDLES: Record<World, string[]> = {
  desert: [
    'Who can sprint over hot sand and still love mud?',
    'Who would bring a bucket to the desert?',
    'Who can outrun a grumpy boulder?',
    'Who takes mud baths before lunch?',
    'Who never gets sand in its shoes?',
    'Who could tiptoe past a giant beetle?',
    'Who can carry a melon over the dunes?',
    'Who would win a staring contest with a cactus?',
    'Who can jump a geyser without spilling its tea?',
    'Who can dash across the dunes?',
  ],
  mountain: [
    'Who can beat a penguin on ice?',
    'Who delivers pizza on a glacier?',
    'Who slides on a fluffy belly?',
    'Who can outrun a giant snowball?',
    'Who wears four mittens, or none at all?',
    'Who can dance on a frozen pond?',
    'Who would build a snowman, then race it?',
    'Who can catch a runaway biscuit in the snow?',
    'Who has the warmest feet on the mountain?',
    'Who can dash over snow and ice?',
  ],
}
