# Rooms

The referee for a party: one Cloudflare Worker, and one small object with its own storage (a Durable Object) for every room. It owns the phases, the clocks, the guesses and the points. Phones only say what they did. The messages are in `shared/protocol.ts`; the phone's side is `web/src/room.ts`.

| File | What it does |
|---|---|
| `src/game.ts` | All the rules. No network or timers, so tests can run it on a pretend clock |
| `src/index.ts` | Web addresses, WebSockets, storage and the alarm |
| `src/cast.json` | Bots, their doodles, courses, riddles and bot names. Written by `npm run bots` |
| `src/guess.ts` | A small stand-in for `shared/guess.ts` |
| `src/doodles.json` | 600 ready-made drawings with the robot's thoughts. Written by `npm run doodles` |
| `../shared/near.ts` | How close a wrong guess is. For the server only: in the game's own files it would give answers away |

A room plays one of two games. `derby` is draw, guess and race. `guess` is Guess the Doodle alone, for 1 to 5 people without bots (`docs/GUESS.md`). It uses the phases `reveal` (ten doodles), `podium` (the end) and `lobby`.

## A race on several phones

`courseId` picks the world, `courseSeed` the course: `mix(world, courseSeed)` gives every phone the same road. Each phone simulates its own animal; the host's phone also the bots and the animals of people who are away (`RoomClient.drives`). Everybody sends about 10 poses a second for what they drive, and draws the rest from the poses that come (`web/src/course/race.js`, `web/src/party/link.ts`).

| What happens | Who drives |
|---|---|
| A phone is silent for 3 s (`silence`), or its line is cut for 1.2 s (`cut`) | The host. Until then the animal runs on by itself on every screen, so the new driver picks it up there |
| It comes back | It takes its animal over from the newest pose |
| The host presses Leave, is cut off or falls silent | The next person, at once or after the same times |
| Somebody comes in the middle | Nobody: they watch and play the next round |

Pressing Leave closes the line with code 4005. Then nobody waits, and the row shows the player as gone.

## Run it here

Needs Node 22.19 or newer. No Cloudflare account.

```
cd rooms
npm install
npm run dev     # http://localhost:8787
```

Then start the game with `VITE_ROOMS_URL=http://localhost:8787` in `web/`. If the game runs on another address than `http://localhost:5173`, for instance to try it on a phone, add that address to `ORIGINS`: put `ORIGINS=http://192.168.1.20:5173` in `rooms/.dev.vars` and start `npx wrangler dev --ip 0.0.0.0`.

```
npm run check        # types
npm run test:rules   # rules on a pretend clock, the client and the closeness list; about 10 seconds
npm run test:race    # whole races on three pretend phones with the real physics: naps, reloads, a host who leaves; about a minute
npm run test:match   # robot players in Guess the Doodle on a local Worker; about 25 seconds
npm run test:derby   # robot players in the derby on a local Worker; just over a minute
npm test             # all four, one after the other
node ../tests/roomrace.mjs   # a whole derby in three real browsers; --rounds=1, --train and --odd are shorter
```

## Settings

In `wrangler.jsonc`:

| Name | Meaning |
|---|---|
| `ORIGINS` | Sites that may use the rooms, with commas between. `*` stands for part of one name, as in `https://my-game-*.vercel.app` |
| `API` | The game's API. The room calls `POST {API}/warm` when people draw. Empty: it never calls anything |
| `TIMES` | Any time from the top of `src/game.ts`, in ms, for example `{ "draw": 60000 }` |
| `CREATE`, `LOOK` | New rooms, and look-ups or connections, per internet address and minute |

`ROOM_KEY` is a secret, sent to the API as `x-room-key`. Without it the room never calls the API.

## Put it online

It costs nothing on the free plan. These steps publish it, so they are for the owner.

```
npx wrangler login
npx wrangler secret put ROOM_KEY     # the same value the API checks
npx wrangler deploy
```

Set `API` and `ORIGINS` first. Then give the address it prints to the web build as `VITE_ROOMS_URL`. Deploying cuts every open line for a moment; phones come back by themselves and rooms keep their state.

## Free plan

Limits read on 25 December 2026: 100,000 requests, 13,000 GB-s and 100,000 rows written a day. 20 incoming messages count as one request, and outgoing messages are free. A quiet room is unloaded while its lines stay open, and that time is not counted. When a daily limit is reached, rooms stop working until midnight UTC.

## New drawings to guess

`tools/doodles.txt` lists the chosen drawings by their key in the Quick, Draw! dataset (Google, CC BY 4.0), each with the robot's five thoughts.

```
npm run doodles -- look    # sheets of candidates for every kind, to choose from
npm run doodles -- steps   # the chosen ones step by step, to write the thoughts from
npm run doodles            # writes src/doodles.json
```

The sheets go to the system's temp folder. A new kind also needs its own list of related words in `shared/near.ts`; `node tests/near.mjs` says so if it is missing.

## New bots or courses

After `server/make_fixtures.py` has written new fixtures, run `npm run bots`. It reads them and fetches each bot's strokes from the Quick, Draw! dataset (Google, CC BY 4.0). A course needs at least 4 bots, or the same animal turns up twice in one race.
