# Rooms

The referee for a party: one Cloudflare Worker, and one small object with its own storage (a Durable Object) for every room. It owns the phases, the clocks, the guesses and the points. Phones only say what they did. The messages are in `shared/protocol.ts`; the phone's side is `web/src/room.ts`.

| File | What it does |
|---|---|
| `src/game.ts` | All the rules. No network or timers, so tests can run it on a pretend clock |
| `src/index.ts` | Web addresses, WebSockets, storage and the alarm |
| `src/cast.json` | Bots, their doodles, courses, riddles and bot names. Written by `npm run bots` |
| `src/guess.ts` | A small stand-in for `shared/guess.ts` |

## Run it here

Needs Node 22.19 or newer. No Cloudflare account.

```
cd rooms
npm install
npm run dev     # http://localhost:8787
```

Then start the game with `VITE_ROOMS_URL=http://localhost:8787` in `web/`. If the game runs on another address than `http://localhost:5173`, for instance to try it on a phone, add that address to `ORIGINS`: put `ORIGINS=http://192.168.1.20:5173` in `rooms/.dev.vars` and start `npx wrangler dev --ip 0.0.0.0`.

```
npm run check   # types
npm test        # rules on a pretend clock, the client, then robot players against a local Worker; just over a minute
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

## New bots or courses

After `server/make_fixtures.py` has written new fixtures, run `npm run bots`. It reads them and fetches each bot's strokes from the Quick, Draw! dataset (Google, CC BY 4.0). A course needs at least 4 bots, or the same animal turns up twice in one race.
