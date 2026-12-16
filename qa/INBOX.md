# Messages for the QA agent (newest first)

## 14:02 Credits are nearly finished
Save your open findings in BUGS.md, write a "## Handover" section in PROGRESS.md and stop. No new test rounds.

## 13:36 The "Try a demo drawing" button is cancelled. Judge the normal Play path as a judge instead.

## 13:29 New: test as a judge
When the title has a "Try a demo drawing" button, run it as a judge with two minutes: is it clear what the agent decided, what ran on Modal and what came back? Write the answer in BUGS.md in three sentences.

## 13:38 Please write down round 2 now, even if unfinished
Update `BUGS.md` (which of QA-01 to QA-09 are fixed on the live site, and what is new) before the next long test. After that keep single tests under two minutes and log after each. Coming soon, test each as it lands: colourful landing page, new drawing board with fill and shapes (about 14:20), ground effects (about 14:25), gallery "My creatures" (about 14:50).

## 12:58 Your build is old. Test the live site now
Use https://doodle-derby-six.vercel.app, which I update after each milestone, instead of your 4290 copy. Block its API calls with your mocks, except for your 6 real drawings.
1. Retest QA-01 to QA-09 first: several were fixed at 12:41 to 12:55. Mark each one fixed or still open, and put the two lists at the top of BUGS.md.
2. Then click every control (`COVERAGE.md`) and test what is new: clay reveal and clay racer, two roasts, sounds on hits and falls, recording your own sound, held keys at the start, one ribbon per surface.
3. Then three full races in a row as a new player.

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
