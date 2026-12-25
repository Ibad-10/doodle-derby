// Which world a course is raced in, and riddles that are true there. Every riddle must fit any random course of its world.
export type World = 'desert' | 'mountain' | 'jungle' | 'candy'

/** The world that suits the ground a creature was trained for. */
export function worldFor(track: [string, number][]): World {
  if (track.some(([ground]) => ground === 'jelly')) return 'candy'
  const grass = track.reduce((sum, [ground, metres]) => sum + (ground === 'grass' ? metres : -metres), 0)
  if (grass > 0) return 'jungle'
  const cold = track.reduce((sum, [ground, metres]) => sum + (ground === 'snow' || ground === 'ice' ? metres : -metres), 0)
  return cold > 0 ? 'mountain' : 'desert'
}
/** The ground in each world, as the course draws it. */
export const GROUND: Record<World, string[]> = {
  desert: ['sand', 'mud'], mountain: ['snow', 'ice'], jungle: ['grass', 'mud'], candy: ['jelly', 'sand'],
}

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
  jungle: [
    'Who can give a coconut the slip?',
    'Who wears a leaf as a raincoat?',
    'Who calls a mud bath a good start?',
    'Who can tickle a hippo and get away?',
    'Who swings on vines before breakfast?',
    'Who leaves the biggest muddy footprints?',
    'Who could hide behind a blade of grass?',
    'Who can make a hungry flower sneeze?',
    'Who packs a spare tail for the jungle?',
    'Who would race a coconut for its milk?',
  ],
  candy: [
    'Who can run on jelly without giggling?',
    'Who would eat the finish cake first?',
    'Who gets jam on all four elbows?',
    'Who could outrun a rolling gumball?',
    'Who brings a spoon to a race?',
    'Who can swim in hot chocolate?',
    'Who sneezes sprinkles?',
    'Who would lick the icing off the kerb?',
    'Who can tiptoe across brown sugar?',
    'Who thinks a lollipop is a climbing tree?',
  ],
}
