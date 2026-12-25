# Brief: screens for the party game
Write only: `web/src/main.tsx`, new files in `web/src/party/`, `web/src/Draw.tsx`, `web/src/Podium.tsx`, `web/src/Results.tsx`, `web/src/Controls.tsx`, the `.css` files, `web/party.html`, `agents/screens/PROGRESS.md`. Do not touch `Race.tsx`, `Track.tsx`, `Snowplay.tsx`, `sim.js` or `Workshop.tsx`: the race and the training camp are being redesigned by others.

Design and build the whole journey for phones, in the game's chunky clay and papercraft style, but better than today. Look at the live screens first (`npm run dev` in `web/`, runs free on recorded data) and list the five worst faults before changing anything.

1. **Title:** Play now, Create room, Join with code, and a smaller Guess the Doodle. A name field remembered on the device. A link such as `/?room=WXYZ` goes straight to joining.
2. **Lobby:** big code, share and copy buttons, five places filling up with people and sleeping bots, host's Start, emoji reactions.
3. **Riddle and Draw:** the room's clock, no "+30 s" in rooms, sends itself at zero, small faces showing who is done, then "What did you draw?" in one tap. `Draw.tsx` keeps every stroke in `ops`: expose them as `Stroke[]` from `shared/protocol.ts`, simplified to at most 30 KB.
4. **Podium for 5:** 3rd, 2nd, 1st, then the rest; the clay animal beside its doodle; votes for best drawing; awards; points; next round; champion after the last. It must work for 1 to 5 people and for the current solo race with 4.
5. **Share card:** one tap makes a 1200 x 675 picture with the doodle, the animal, the place and a funny line, using the phone's share sheet with a download as fallback.
6. **Race controls:** `Controls.tsx` for touch: steer by dragging anywhere on the left half, big Jump and Sprint on the right, a snowball button. No GO button and no gears on touch. Keep keyboard play as it is. List the props you need from the race.
7. **No dull waits:** load the physics engine, race code and bot models in the background while people are in the lobby and drawing. Measure what the title screen downloads before and after, and shrink it.
8. Clear states for: wrong code, full room, connection lost and returning, joined mid-round, host left, today's limit reached.

Everything shown comes from a `Room` (`shared/protocol.ts`). The real client is `web/src/room.ts`, written by another agent, so build against a small interface with a scripted fake room in `web/src/party/fake.ts`. `web/party.html` lets you step through every state. Leave clear places for `<GuessRound>` and the training camp.

The current solo game must still work from start to finish.

**Done when:** `npx tsc --noEmit` and `npm run build` pass; the solo game works on recorded data; every state has been looked at in screenshots at the three sizes, with no overlaps or cut-off text.
