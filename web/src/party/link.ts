// Ties a race on this phone (course/heat.ts) to its room: who drives what, poses out, finishes and throws both ways. No screens in here.
import type { Heat, HeatEvent } from '../course/heat'
import type { Net } from '../course/race.js'
import type { RoomClient } from '../room'

export function makeLink(client: RoomClient) {
  const { room, you } = client.getSnapshot(), players = room!.players
  const me = players.findIndex(p => p.id === you), late = client.raceTime() > 0.3
  let asked: number | undefined, waited = 0, given = false
  /** The host's phone looks after my animal while I am away. Once I know that, I let go of the old one, see where it is now, and take it back.
   *  A page that hung, for instance while it built the track, has only old news at first: it waits a moment for fresh news. */
  function mine() {
    if (!client.getSnapshot().taken.includes(you!)) { given = false; asked = undefined; waited = 0; return true }
    if (!client.informed) return false
    if (given) return true
    const now = client.raceTime(), news = client.latest(me)
    if (asked === undefined) { asked = now; return false }
    waited += Math.min(now - asked, 0.25) // a picture that took seconds is no time in which news could be read
    asked = now
    return given = (!!news && now - news.time < 0.5) || waited > 1.5
  }
  const net: Net = {
    late,
    drives: i => i === me ? mine() : client.drives(i),
    pose: i => client.pose(i), latest: i => client.latest(i), quiet: i => client.quiet(i),
  }
  return {
    net,
    /** My place in the row, or -1 for somebody who only watches this round. */
    me,
    /** Whom to follow at first: me, or else a person rather than a bot. */
    focus: me >= 0 ? me : Math.max(0, players.findIndex(p => !p.bot && p.connected)),
    skills: players.map((p, i) => i === me ? undefined : p.skill ?? 0.7),
    /** Far before GO as long as the room has not named the time. */
    time: () => client.getSnapshot().room!.phase === 'reveal' ? -60 : client.raceTime(),
    /** Call it after every step of the heat, with what happened in it. */
    tell(heat: Heat, events: HeatEvent[]) {
      const { racers, race } = heat, who = (i: number) => i === me ? undefined : players[i].id
      for (const e of events) {
        if (racers[e.i].remote) continue
        if (e.type === 'finish') client.send({ t: 'finish', time: racers[e.i].finishedAt!, falls: racers[e.i].falls, player: who(e.i) })
        if (e.type === 'toss') client.toss(players[e.at].id, who(e.i))
      }
      if (heat.clock > 0) racers.forEach((r, i) => { if (!r.remote) client.sendPose(race.out(i)) })
    },
    /** Balls thrown on other phones. Returns how to stop listening. */
    listen: (heat: Heat) => client.on(m => {
      if (m.t === 'toss') heat.incoming(players.findIndex(p => p.id === m.from), players.findIndex(p => p.id === m.target))
    }),
  }
}
export type Link = ReturnType<typeof makeLink>
