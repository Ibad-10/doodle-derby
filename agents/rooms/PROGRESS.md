# Progress: the rooms server and its client

The brief's "Done when" list is met on a local Worker. Nothing has been deployed or tried on a real phone.

## What works
- `rooms/`: a Cloudflare Worker with one SQLite Durable Object per room, WebSocket Hibernation and one alarm. Rules are in `src/game.ts`, network and storage in `src/index.ts`.
- `web/src/room.ts`: create, join, look up, reconnect, shared clock, `subscribe`/`getSnapshot` for React, poses at 10 a second, others drawn 120 ms late. 3 KB zipped.
- The whole match: lobby, riddle, draw, reveal, race, podium, three rounds, champion, lobby again.
- Bots and courses come from `src/cast.json`, which `npm run bots` writes from the game's fixtures.
- `rooms/README.md`: running, settings and deploying.

## Tests
In `rooms/`, after `npm install`. Both type checks print nothing when they pass.

```
npm run check                      passes
npx tsc --noEmit   (in web/)       passes
npm test                           tests 35, pass 35, fail 0, duration_ms 67339
```

25 of these run the rules on a pretend clock with the real times, 4 test the client, and 6 use a local Worker with short times and robot players. After that run I made the id check in the robot test stricter and ran that one test again: it passes.

| Asked for | Test |
|---|---|
| 5 robots finish 3 rounds, one drops, is taken over, returns, same order for all | `5 robots finish 3 rounds...` |
| No answer leaks | The same test scans every message to every robot. `reveal: timing, points, no answer leaks` does it for 25 more rooms, with players shouting answers |
| Wrong codes, full rooms | `wrong codes, full rooms, empty names, strange origins` |
| Host leaving | `the host leaves mid-race...`, `the host going silent or leaving...` |
| Oversized messages | `oversized and endless messages end the line, not the room` |

A separate reader reviewed the code. Of its 7 points, 2 were fixed (a restart mid-race took every animal away; a crowded room turned people down although places had just come free). The other 5 were checked and left: storage writes here are synchronous, the sculptor's 45 s gap across rounds is meant, a full room is really full, a missing server address cannot be fixed by trying again, and points only hint at a doodle's level.

## Choices to check
- **Creature ids wait too.** The protocol says ids go to everyone once drawn. But anybody can look up a creature's name with its id, and bot ids contain the animal. So others get an id only when its doodle is over; the artist has it at once.
- **Guesses that contain any hidden answer are never passed on.** A "close" guess shows the others who was close, not the words. The guesser gets an empty text too, so the screen should show what was typed itself.
- 8 s of grace after the draw clock, only for people who had started, because the drawing still has to reach the API.
- Bots' doodles fill the reveal up to 4. Alone, your own doodle is skipped.
- Bots take a place but get 0 points. Not finishing is worth 70. A tie in the votes gives everybody at the top 100.
- `Result.points` is everything earned in that round. "Comeback" compares with the last round's place, so round 1 has none. "Sniper" counts throws, not hits.
- Voting is open for 20 s on the podium. The podium moves on after 60 s by itself.
- Emojis: faces, hands, hearts and party signs only. A camel emoji would give a doodle away.

## Weak spots
- **All human doodles count as medium (100 points).** The room is never told how sure the drawing reader was. See below.
- With 4 bots in the fixtures, animals repeat from round 2.
- Bot levels are my own judgement (all easy).
- Finish times come from phones. The room refuses impossible ones, but someone could shave off up to 1.5 s.
- Animals that do not finish are ranked in start order, because the room does not know how far they got.
- Real hibernation, real networks and the free plan's limits were not measured. Restarts are only tested by reloading the saved state.
- No block list for names.

## Needs from others
**Lead**
- `shared/protocol.ts`: `ready` with `clay?: boolean`. The room must tell "still training" from "trained, clay still coming". The room and `client.ready(clay)` already use it. Without it, a player whose clay fails ends up on a bot animal after 90 s.
- `shared/protocol.ts`, nice to have: `Room.waiting` with the names of people watching; the drawing time in `Doodle` (12 s, then 5 s to guess); a level for human doodles.
- `drawn` with `creatureId: ''` means "could not be trained". It is still guessed and the artist drives a bot animal. Please note it in the protocol.
- When `shared/guess.ts` is merged, replace `rooms/src/guess.ts` with the one line written at its top, and run `npm test` again.
- Owner: deploy, `ROOM_KEY`, `API`, `ORIGINS`, and `VITE_ROOMS_URL` in the web build (steps in `rooms/README.md`).

**Server**
- `POST /warm` with `{kind: "clay"}` or `{kind: "training", count}`, checking `x-room-key`.
- Drawings per hour are limited per address (30). A party on one Wi-Fi can reach that.

**Screens**
- `you` not in `room.players` means watching. Snapshot `error` has the reason when `status` is `over`.
- Send `drawn` at zero at once, with whatever answer there is.
- Load bot models without waiting for ids: they are hidden until the reveal.
- A solved doodle ends early, so `endsAt` can move. Time the drawing from `startsAt`.

**Race**
- Simulate animal `i` when `client.drives(i)`, call `client.sendPose` every frame, draw the others from `client.pose(i)`, and send `finish` for each animal you drive.
- After a nap or a reconnect, start from `client.latest(i)` with the time from `client.raceTime()` and send one pose. That takes the animal back. Poses more than 2 s behind the clock are refused.
- The same when this phone becomes the host: carry on from `latest(i)`.

## New packages (only in `rooms/`, for development)
`wrangler` 4.176.0 (local Worker, tests, deploy), `@cloudflare/workers-types` 5.20261216.1, and `typescript` 7.0.2 as in `web/`. Each was at least 7 days old.

## Credits
The four bots' strokes are from the Quick, Draw! dataset by Google, CC BY 4.0. They are the same drawings the fixtures already use; the keys are in `src/cast.json`.

Cloudflare docs read on 25 December 2026: WebSockets, alarms, SQLite storage, limits, pricing and rate limiting for Durable Objects and Workers.

## Slips
At the start I ran one read-only git status, log and file list, in the same step as reading the rule against it. Later I queued `wrangler deploy --dry-run`, noticed it is on the forbidden list and stopped it before it ran. Nothing was changed or sent by either.
