export function smooth(x) {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}

function sample(frames, index) {
  const i = Math.floor(index)
  if (i >= frames.length - 1) return frames.at(-1)
  return frames[i].map((v, k) => v + (frames[i + 1][k] - v) * (index - i))
}

export function camp({ events }) {
  const results = events.filter(e => e.data?.frames?.length)
  const winner = results.reduce((a, b) => a.data.distance > b.data.distance ? a : b)
  const drills = []
  function add(id, line, flop = false) {
    const { job, data } = results.find(e => e.i === id)
    const height = id === 18 ? (flop ? 1.78 : 1.51) : flop ? 1.45 : 1
    drills.push({ id, line, flop, height, frames: flop ? data.flop : data.frames, ice: job.world === 'ice' })
  }
  // Editorial order, not the arrival order of results.
  add(18, 'Easy on the takeoff!', true)
  add(17, 'Now that’s a trot!')
  add(16, 'Tiny hops on ice!')
  add(15, 'Try a little spring!', true)
  add(15, 'Hop, hop, hop!')
  add(14, 'Look at those feet!')
  add(19, 'Careful, it’s slippery!')
  add(18, 'That’s more like it!')
  add(31, 'Smooth as butter!')
  add(21, 'Mind the ice!')
  add(30, 'Keep that tail up!')
  add(32, 'Found your grip!')
  add(29, 'You’re flying!')

  return (time, ready, still = false) => {
    if (time >= ready) {
      const elapsed = still ? 3 : Math.min(time - ready, 3)
      const arrived = elapsed === 3
      return {
        leaving: true, arrived, q: sample(winner.data.frames, elapsed * 15),
        lineX: winner.data.frames[45][0] + .96,
        line: arrived ? 'Ready to race!' : 'To the start line!'
      }
    }

    let t = Math.max(0, time - 2), i = 0
    while (t >= (drills[i].flop ? 3 : 4)) {
      t -= drills[i].flop ? 3 : 4
      i = (i + 1) % drills.length
    }
    const { id, frames, line, flop, ice, height } = drills[i]
    // The recording has 25 poses per second. Slow the pratfalls for readability.
    const index = time < 2 ? 0 : still ? (flop ? 31 : 64) : flop ? t * 20 : t * 25
    const crash = flop && (i === 0 ? index >= 27 : index >= 38)
    const impact = flop ? index - (i === 0 ? 36 : 48) : -1
    // Give only the high jumps a wider shot. Leave the small drills close.
    const pull = smooth((index - (id === 15 ? 23 : 0)) / (flop ? 16 : 10))
    const previous = drills[(i + drills.length - 1) % drills.length]
    const settle = still || time < 2 ? 0 : 1-smooth(t/.48)
    return {
      leaving: false, q: sample(frames, index), ice, crash, impact,
      height: 1 + (height - 1) * pull + (previous.height - 1) * settle,
      line: time < 2 ? 'Wake up, little legs!' : crash ? (i ? 'Wrong way!' : 'Nose up, tail down!') : line
    }
  }
}
