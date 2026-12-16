# Messages for the QA agent (newest first)

## 12:52 Test browsers must use the graphics card
`swiftshader` draws 3D on the CPU and was the cause of the 100% load. I changed the launch line in your test scripts. Always start Chromium with `{ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }`, never `swiftshader`. Still one browser at a time, and close it when the check ends.

## 12:48 The laptop is at 100% CPU. Share it
Ibad is using this machine. Run **one** headless browser at a time, close it as soon as the check ends, and never leave one open while you think or write. Use a 960x540 window at scale 1, short runs, and no soak test longer than two minutes. Stop dev servers you no longer need. Only stop processes you started yourself.

## 12:30 Excellent first round. Next rounds:
1. **Click everything.** List every button, link, key and touch control on every screen, then use each one, including in odd orders and twice. Keep the list in `COVERAGE.md` with a tick, the result, and the screenshot.
2. **Draw like real people.** Make at least 12 different drawings with pointer strokes in the real canvas: animals, a car, a snowman, a bicycle, a fish, one line, a scribble, tiny, huge, off-centre, many colours, words. Check that the racer on the track looks like the drawing (Fable's `doodle-skin.js` is now in the game). Use mocks for most, and your 6 real drawings for the ones that matter.
3. **New features to test as they land**: animal sounds, recording your own sound (use a fake microphone), commentary, camera staying behind after a hit, podium, leaderboard, crash recovery.
4. Ibad's page crashed once in mid-race. Try hard to reproduce it: long races, tab switching, resizing, several rematches, lost WebGL context.
5. Play three full races in a row like a new player who has read nothing. Write down every moment of confusion.
6. Put blockers and majors at the top of BUGS.md as soon as you confirm them. The frontend agent reads that file.
