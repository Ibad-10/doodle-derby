# UI handoff

Design only. Open [mock.html](mock.html) directly in this checkout. Press M
or tap a heading for the screen picker. Swipe or use Left/Right. Choose
Replay guesses to see the pencil, incoming guesses, masked clues, solve and
reveal. Pick Artist separately. Nothing is sent or stored.

- [Five priorities](SUMMARY.md), [review and effort](REVIEW.md), [style guide](STYLE.md).
- Twelve views each at [390 x 844](shots/grid390.jpg), [844 x 390](shots/grid844.jpg)
  and [1280 x 720](shots/grid1280.jpg). Individual files use `shots/<width>-<view>.png`.
  [Share image](shots/card.png) is a separate 1200 x 675 export.
- Looked at both batches of pictures. The second separates points from
  votes, keeps the pen clear of the tape at the start, uses "You" in the
  local feed and gives the clay a white edge. No game files changed.

## Checks

Ran `VITE_API_URL='' npm run dev -- --host 127.0.0.1 --port 5249 --strictPort`
in `web/` with requests restricted to loopback in the browser. Saw "Demo
data", "Who could make this trip?", "Draw your racer" and "Coach's notebook"
in sequence at 390 x 844. Closed the browser and stopped that server.
Only one headless browser ran at a time. No packages installed.

From the repository root, `node agents/ui/shots/capture.mjs` initially
failed with `net::ERR_FILE_NOT_FOUND` before the mock existed. Output of
the full visual check after the design pass:

```text
ink/paper 12.78, ink/#ffffff 13.88, ink/sun 9.36, good/mint 5.73, good/paper 6.55, warn/#ffffff 6.86, #4b5b72/#ffffff 6.91
ink/p1 7.37, ink/p2 7.94, ink/p3 6.41, ink/p4 7.56, ink/p5 7.20
Desert sky/#ffffff 4.86, ink/ground 7.57, shade/#ffffff 6.28, accent/#ffffff 7.12, accent/paper 6.55
Snow sky/#ffffff 5.86, ink/ground 11.35, shade/#ffffff 8.94, accent/#ffffff 8.14, accent/paper 7.49
390x844: 12 screens
844x390: 12 screens
1280x720: 12 screens
PASS: frames, 44px targets, keyboard, answer visibility, reduced motion, entry, navigation, votes, replay, 1200x675 card
```

The last assertion originally measured the **element**. Reading the PNG
showed `(1200, 676)` because the 720 px preview centred it on a half pixel.
Changed export to a native-size viewport and checked the encoded dimensions
instead. The script now reports the card separately. Ran just the affected
check: `node agents/ui/shots/capture.mjs --card`

```text
PASS: card.png 1200x675
```

Final file checks, from the same directory:

```sh
node -e "const fs=require('fs');const a=fs.readdirSync('agents/ui/shots').filter(f=>f.endsWith('.png')); for(const f of a){let png=fs.readFileSync('agents/ui/shots/'+f);const size={390:[390,844],844:[844,390],1280:[1280,720],'card.png':[1200,675]}[f.split('-')[0]];require('node:assert/strict').deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],size)} console.log(a.length+' PNG dimensions correct')"
python - <<'PY'
from pathlib import Path
import re
p=Path('agents/ui'); n=len((p/'SUMMARY.md').read_text().split()); assert n<300
links=[t.split('#')[0] for f in ('SUMMARY.md','STYLE.md','REVIEW.md') for t in re.findall(r'\]\(([^)]+)\)',(p/f).read_text())];assert all((p/l).is_file() for l in links)
print(f'{n} words; {len(links)} local links resolved')
PY
```

```text
37 PNG dimensions correct
237 words; 27 local links resolved
```

## What is weak

- This is a storyboard. Fields accept text, but Send steps through scripted
  states. The keyboard is an illustration. Test actual keyboards, predictive
  rows, long names, multiword answers and focus retention on devices. The
  shortest landscape view fits only two guesses. Compact line spacing is for
  short copy only. The visual lint also flagged the picker padding, shadows
  and striped tape. The latter two are intentional paper cues.
- Replay uses a 12-second drawing plus four seconds to finish guessing,
  illustrating the room brief. The 75 points show a medium solve halfway
  through the window; the artist gets 2 x 25. Place points follow the room
  brief. The sample word, near miss, poses and clock frames are illustrative,
  not measured play or proof of the matching rules.
- The race is a separate Last Lift example using the supplied still. Its
  painted lanes are baked in. Don't bring them into the shared-road build.
  The model and doodle pairing illustrates a reveal; it isn't a new training
  run. No live physics, sound, network secrecy or game suite was tested.

## Needs from others

1. Lead and rooms: `Doodle` has `answer?` after time, but no safe slot mask.
   Supply only the current blanks, spaces and released letters. Do not send
   the full answer or future hints in advance. Keep correct guess text empty.
   Provide an authoritative award delta or isolate the corresponding points
   update before showing a score pop.
2. Guess and camp: hide animal names, speech, labelled assets and clay until
   reveal. Keep artist and solved views read-only. Reconcile the close example
   with the actual judge. Use room time, not the storyboard interval.
3. Screens and race: apply the kit one screen at a time after merge. Keep the
   room code and feed out of exports. Check the hazard view while holding
   Sprint, and keep native keyboard play on desktop.

## Sources and size

No new external assets or game download. `mock.html` is 38,161 bytes.
`shots/art/` holds 74,660 bytes of WebP stills and a 112-byte offline title
snapshot from `web/src/game.ts`, checked against that export. The capture
script is 6,592 bytes. The 37 PNGs total 8,979,543 bytes; the three contact
sheets total 1,732,962 bytes. Keep these review files out of the game bundle.

- Supplied `lab/track/concept-*.png` and `docs/images/reindeer-*` are used
  in place. Clay stills rendered offline from `web/public/fixtures/skins`
  with the installed Three.js (MIT). The penguin illustration, badge faces,
  icons and paper details are drawn in the mock.
- Camel, snake and spider lines cropped and converted from the game's rival
  fixture. Google [Quick, Draw!](https://github.com/googlecreativelab/quickdraw-dataset),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Existing Lilita One and Patrick Hand fonts, SIL OFL 1.1, licences in
  `web/public/assets/`. Suggested interface sounds: Kenney Interface Sounds
  1.0, CC0. See `web/CREDITS.md`. No audio files added.
