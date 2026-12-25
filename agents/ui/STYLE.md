# The racer's sketchbook

Use one piece of white paper for the player's marks. Tape it into the world.
At the finish, put the clay animal beside it, at roughly the same scale and
with the same markings. That's the picture friends should want to keep.

Open [the storyboard](mock.html). Press **M** or tap a heading for the index
and **Replay guesses**. Use Left/Right or swipe between stills. On the race
screen tap the top strip. The controls illustrate the proposed game; they
don't start a room, judge guesses or run physics.

| Contact sheets | The hard case | The payoff |
|---|---|---|
| [390 x 844](shots/grid390.jpg) | [Typing](shots/390-close.png) | [Reveal](shots/390-reveal.png) |
| [844 x 390](shots/grid844.jpg) | [Typing](shots/844-close.png) | [Reveal](shots/844-reveal.png) |
| [1280 x 720](shots/grid1280.jpg) | [Typing](shots/1280-close.png) | [Reveal](shots/1280-reveal.png) |

## A common kit

These are suggested values for the merged screens. Scope them to the game
stage. The mock keeps dimensions local where they only affect one picture.
Use the `title` export in `web/src/game.ts` for every wordmark, including
the share image. Refit the lettering when the name changes.

```css
:root {
  --face: Lilita, sans-serif;
  --hand: Hand, sans-serif;
  --ink: #172d4b;
  --paper: #fff5db;
  --white: #ffffff;
  --edge: #d5af79;
  --sun: #ffce46;
  --heel: #bf701c;
  --good: #006454;
  --mint: #c1f2d2;
  --warn: #a72b40;
  --hint: #4b5b72;
  --p1: #64c7ff;
  --p2: #ffb63e;
  --p3: #ee93ce;
  --p4: #42d6ac;
  --p5: #c3afff;

  --logo: min(21vw, 10dvh);
  --headline: clamp(32px, 7dvh, 56px);
  --guess-title: clamp(25px, 7.8vw, 39px);
  --room-code: 64px;
  --answer: 38px;
  --letter: 26px;
  --clock: 22px;
  --primary: 24px;
  --action: 18px;
  --name: 17px;
  --small: 15px;
  --writing: 21px;
  --headline-leading: 1;
  --label-leading: 1.1;
  --note-leading: 1.15;
  --tracking: -.025em;
  --keyline: .16em;

  --gutter: 12px;
  --group-gap: 8px;
  --panel-gap: 12px;
  --panel-pad: 20px;
  --panel-radius: 22px;
  --sheet-radius: 9px;
  --lift: 0 5px var(--edge), 0 13px 20px #14234345;
  --sheet-lift: 0 3px #e1d7c3, 0 6px 10px #172d4b29;
  --stitch: 2px dashed #be88465c;
  --stitch-inset: -9px;
  --tape-angle: -3deg;
  --tape-height: 21px;
  --tape-width: 28%;
  --scene-blur: 3px;
  --scene-scale: 1.03;

  --hit: 44px;
  --main-hit: 54px;
  --key-radius: 16px;
  --key-pad: 14px;
  --key-shadow: inset 0 3px #ffffff75, 0 4px var(--edge), 0 8px 10px #11264630;
  --press: 3px;
  --pressed-shadow: inset 0 2px #172d4b24, 0 1px var(--edge);
  --ring: 3px solid var(--ink);
  --ring-gap: 2px;
  --ring-halo: 0 0 0 7px white;
  --field-height: 47px;
  --field-border: 2px solid var(--ink);
  --field-radius: 14px;
  --badge-radius: 12px;
  --badge-pad: 6px 11px;
  --icon: 24px;
  --icon-stroke: 2.5;
  --avatar: 38px;
  --status: 19px;
}
[data-world="desert"] {
  --sky: #137c91; --ground: #f9b158; --shade: #9d4629;
  --accent: #006454;
}
[data-world="mountain"] {
  --sky: #3365aa; --ground: #d2ecff; --shade: #304978;
  --accent: #264e91;
}
@media (min-width: 900px) and (orientation: landscape) {
  :root {
    --logo: min(8.8vw, 14dvh); --guess-title: 54px;
    --room-code: 84px; --answer: 56px; --letter: 46px;
    --clock: 32px; --writing: 25px; --name: 20px;
    --panel-gap: 22px; --panel-pad: 24px; --field-height: 56px;
  }
}
@media (orientation: landscape) and (max-height: 540px) {
  :root {
    --logo: 12dvh; --guess-title: 26px; --answer: 27px;
    --clock: 18px; --letter: 23px; --writing: 17px; --small: 14px;
    --panel-gap: 8px; --panel-pad: 12px; --field-height: 44px;
  }
}
```

### Lettering

Reuse the two open fonts already in `web/public/assets/`. No new font
download or outside font service. Both are regular weight 400, SIL Open
Font License 1.1. Keep the existing licence files with the fonts.

| File | Bytes on disk | Use |
|---|---:|---|
| `lilita.ttf` (Lilita One) | 26,332 | Headings, buttons, names, codes, points and clock. Load first. |
| `patrick.ttf` (Patrick Hand, alias `Hand`) | 152,636 | Riddles, guesses, field text and coach lines. Load in the background with `font-display: swap`. |

Set the outlined headings with `paint-order: stroke fill`. The ink edge is
part of the contrast pair. Only the logo gets tilted letters. Keep codes,
timers, guesses and clues level. Set codes in capitals with `.09em` spacing.
Reserve space for the widest clock value. Use the hand only for short lines;
give longer help text 1.35 line height. Do not shrink names to fit: use one
line with an ellipsis and show the full name in the roster.

### Contrast and identity

WCAG relative luminance, sRGB, ratios to 1. Values below are from the mock's
computed colours. Read each pair in either direction. All text pairs clear
4.5:1. Backgrounds are never the only surface behind text that has to be read.

| World | White / sky | Ink / ground | White / shade | White / accent | Accent / paper |
|---|---:|---:|---:|---:|---:|
| Sun Beetle Canyon | 4.86 | 7.57 | 6.28 | 7.12 | 6.55 |
| Last Lift | 5.86 | 11.35 | 8.94 | 8.14 | 7.49 |

Ink on paper 12.78, white 13.88, gold 9.36. Success ink on mint 5.73
and on paper 6.55. White on warning red 6.86. Hint on white 6.91.
Never put white type on gold. Do not count a shadow as contrast.

| Seat token | Face outline | Ink contrast |
|---|---|---:|
| `--p1` | Blue circle | 7.37 |
| `--p2` | Amber triangle | 7.94 |
| `--p3` | Pink square | 6.41 |
| `--p4` | Green diamond | 7.56 |
| `--p5` | Lilac flower | 7.20 |

The hues can converge with colour-vision loss. Shape, name and fixed seat
order identify each person even without colour. Tie the face to player ID,
never current place. Give your own face the label "You". Use the pencil
badge for the artist, a white tick on green for solved, and an explicit
CPU label for bots. Pair disconnects with "Rejoining", not a dimmer colour.
Expose the same words to assistive technology. In a fast feed reduce faces
to 23 px but retain the 2.4-unit outline on a 40-unit drawing.

### Things people touch

- Primary: gold face, ink label, amber heel, 5 px inset dashed seam. One
  per decision. Secondary: world accent, white text, `#102e46` heel.
  Utilities: paper face and tan heel. Press down 3 px, leaving 1 px of
  heel. No sideways movement. Hover brightens by 4% on pointer devices.
  Disabled: flat paper, hint ink and a reason beside it. Keep focus visible.
- Buttons have a 44 px minimum on both axes, including palette keys.
  A 36 px crayon sits inside the key. Ring both the chosen colour and tool.
  More opens the extra tools; don't make a clipped swatch the only clue.
- Use a single cream backing for related controls. Tape belongs on white art
  paper. Keep its middle clean, with no grain, prompts, reaction particles
  or labels over the strokes. Set aside an actual margin for the artist
  when a drawing reaches a corner. Rotate keepsakes, never the active board.
- Fields are white with 12 px side padding. Use real labels. Enter and the
  send icon do the same thing. Preserve focus after misses. A bad room code
  gets a red border and "Check those four letters" below it. Keep the code
  editable. A full room gets "Room full" and a way back to Create room.
- Use solid ink badges for location and time. Draw icons with round ends
  and joins in a 24-unit square. Filled heart = vote cast; outline = available.
  Give icon-only buttons a spoken label. Save emoji for reactions.

## Scenes

**Title and lobby.** Show a taped drawing, a bent pen arrow and an isolated
model with a white cut edge. Keep the main action within thumb reach.
Lead with Play now; put private rooms together. Show the world behind the
lettering, not a different visual identity for each course. Give the host
Start and guests "Waiting for the host". Sleeping CPUs make it clear a
small group can play. A four-letter room code is not a score.

**Backdrops.** Canyon: high turquoise sky, chalky clouds, orange mesas,
flowering cactus and the winged gate. Mountain: cold sky, blue shadows,
white firs and a single red lift. No permanent garland. Use the mock's
softened scenery for menus only; in production prefer a pre-softened still
or a quiet camera to filtering live 3D. Tint the upper third with sky.
Retain the camp's treadmill and a short coach bubble between drawings.
During a guess, hide any model or cue that might identify the answer.
Never soften the track, the artwork or a hazard warning.

**Draw.** Keep the 512 x 512 logical sheet square. At 390 px use the width
minus the gutters. In landscape put the prompt and ready faces to the left,
tools to the right. The countdown belongs to the room. No time extension.
Done leads to "What did you draw?" before the guessing round.

**Guess the Doodle.** Size from the visible viewport, not the full document.
Budget for the field and send key first. At 390 x 844 the pictured keyboard
takes 287 px. That leaves 557 px for the header, paper, faces, last three
guesses and entry. At 844 x 390 keep the last two lines beside the drawing.
At 1280 x 720 use a 1.65:1 drawing-to-conversation split. Pin the composer
above the real keyboard using the visible viewport's height and offset on
resize and scroll. Don't subtract a keyboard twice. Respect safe insets.
The keyboard in the mock is a sizing illustration, not a control to ship.

| Still | What happens |
|---|---|
| [Start](mock.html#start) | Blank slots, artist badge and the first wavering line. No choices. |
| [Flow](mock.html#flow) | Show the latest guesses by name. Let players keep typing while the feed moves. |
| [Close](mock.html#close) | Reveal one allowed letter. Keep "So close!" beside the local miss. Show "Mia got it!" without her text. |
| [Solved](mock.html#solved) | Tick the face and replace the field with earned points. The answer stays hidden. |
| [Artist](mock.html#artist) | Keep the whole conversation and a count of solvers. No field. Award the artist for each solve. |
| [Reveal](mock.html#reveal) | Replace blanks with the word only when released. Stop the timer. Move on without waiting for a model. |

In rooms, only show the supplied mask. Preserve gaps between words. Wrap
at a word boundary before reducing spacing. For long words, let slots
wrap onto a second centred line. Put long guesses in the log with safe
wrapping. Keep the newest line visible without forcing someone reading
older guesses to lose their place. Announce new lines politely, not every
clock tick. Render player strings as text; validate lengths in the room.

**Race.** Reserve the middle for the runner and the road ahead. Put place,
course progress and sound along the top. Drag left, jump or sprint right.
Keep stamina on Sprint. Put throws above the two main keys. When the surface
changes, show the temporary shift prompt beside the action cluster, not
across the animal. Show a patterned footprint before an obstacle moves,
with at least two seconds of warning. Keep keyboard shortcuts available.
The pictured controls show the touch arrangement even on a large screen.

**Finish.** Announce third, second and first, then settle into the five rows.
Show place points in their own column. A heart votes for artwork, not speed.
Pair each model with the original drawing. The selected pair gets the big
stage. A missing model uses the puffed drawing. Share a 1200 x 675 image,
not a screenshot of the buttons or the room code. Keep a tall crop for a
phone preview. Use the game name, place and one line about the animal.

## Feel and sound

```css
:root {
  --press-time: 90ms;
  --score-time: 320ms;
  --score-peak: 1.06;
  --score-rise: 6px;
  --letter-time: 160ms;
  --line-time: 140ms;
  --place-gap: 350ms;
  --celebrate-time: 800ms;
  --replay-ink: 12s;
  --ease: cubic-bezier(.16,1,.3,1);
  --tap-gain: .16;
  --ink-gain: .035;
  --near-hz: 330;
  --near-gain: .08;
  --near-time: 85ms;
  --solve-gain: .18;
  --clock-hz: 660;
  --clock-time: 55ms;
  --clock-gain: .06;
  --start-hz: 880;
  --finish-gain: .22;
  --speech-bed: .12;
}
@media (prefers-reduced-motion: reduce) {
  :root {
    --press-time: 0ms; --score-time: 0ms; --score-peak: 1;
    --score-rise: 0px; --letter-time: 0ms; --line-time: 0ms;
    --place-gap: 0ms; --celebrate-time: 0ms;
  }
}
```

These are mix targets, not measured volumes. Read gain as a linear multiplier.
Use the existing audio context after a gesture. One mute switch covers every
cue. Never require sound to play.

| Moment | Picture | Sound |
|---|---|---|
| Tap or join | Heel compresses or a face appears | `click_001.ogg` once at tap gain |
| Replay | Pencil follows the drawing with short pauses at lifts | Soft filtered paper noise only while moving; no sound per guess in the feed |
| Near miss | Small gold label by your line | One quiet rounded 330 Hz note, local only |
| Solve | Tick persists; points rise once, peak at 65%, then settle | `confirmation_001.ogg` once for your solve |
| Last seconds | Red clock plus numerals, no flashing | Short ticks at 3, 2 and 1, never during narration |
| Race start | Open the view on Go | A higher 880 Hz note; let the course ambience take over |
| Fall and recovery | Dust or snow puff at contact | `bong_001.ogg` at tap gain, once per impact |
| Podium | Reveal in place order, one brief scatter at the edges | Confirmation at finish gain, music down to speech bed under the coach |

With reduced motion, show completed stroke groups at the same times. No
travelling pen, bouncing score, camera shake, parallax or flying particles.
Use immediate ticks and a stationary award. Do not change the guessing window.
