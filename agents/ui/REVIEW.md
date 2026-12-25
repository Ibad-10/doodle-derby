# What gets in the way today

I played the recorded phone build through the first coach response. The race,
results and gallery notes below come from the supplied pictures and styles.
The camp and track pictures are proposals, not screens I saw in that build.

## Worst first

1. **The game gives the answer away at the very moment friends should guess.**
   After Done, the notebook leads with the coach's guess. The drawing is a
   small square above the voice recorder. Half the sheet sat empty on my
   phone. Later, the desktop version fills it with jobs, trials and distances.
   Keep the camp's moving pencil and taped page idea, but reverse its last
   frame: give the page the stage, remove the three answer buttons and leave
   the treadmill offscreen while typing. Hold the name, voice and model until
   time's up. [Keyboard open](shots/390-close.png) / [Artist](shots/1280-artist.png)

2. **The title sells a winter holiday. The unusual part of the game is missing.**
   At 390 px I saw bulbs, cabins, Santa hats, a Play button and a big empty
   snowbank. The riddle still says North Pole when the ground changes to sand.
   Put one crooked drawing beside the actual lump of clay it became. Use that
   pair again after the race. Keep the tilted lettering. Change the location
   behind it, including the light and skyline, not just the button colour.
   [Title](shots/390-title.png)

3. **The driver has to read too much.** The old race picture has lane labels,
   several obstacle types and gear advice competing with the animal. In
   `style.css` the phone rules shrink CPU labels to 10 px; the handover
   reports a collision between Snow and the caption. Put position, route
   and mute at the top. Give the lower right to actions and the left half to
   steering. Warn on the road. Never put commentary underneath a thumb.
   [Race](shots/844-race.png)

4. **The drawing board hides everyday tools.** On the recorded phone screen,
   a partial width key and half a purple swatch are the only clues that both
   rows scroll. The default cell in `draw.css` is 40 px. The prompt and hint
   are smaller than the clock. Keep the big square. Move undo, redo and a
   labelled More action into reach, and put shapes, mirror, the rest of the
   colours and less common commands in that tray. Give the riddle two lines.
   [Drawing board](shots/390-draw.png)

5. **The finish looks like a report.** In `docs/images/podium.jpg` the
   smallest objects are the animals. A time table, notes and four actions
   have comparable weight. The gallery already knows the better trick:
   put the scribble next to the sculpture. Enlarge the winning pair, show
   all five pairs below, and keep points distinct from voting buttons.
   Save that same composition without the controls.
   [Podium](shots/390-podium.png) / [Export](shots/card.png)

6. **The old identity system stops at "me" and "CPU".** A red tag and three
   dark tags were serviceable in solo play. In a room, name changes, sorting
   and identical animals will make it hard to follow a friend. Give each
   seat a face with its own outline. Keep it across the roster, guesses and
   results. Reserve the tick for finished work and the pencil for the artist.
   [Lobby](shots/390-lobby.png)

7. **Too many objects feel pressable.** Stitched paper, raised labels, glossy
   buttons and pinned notes all cast similar shadows. Pine and red carry both
   brand and state. Keep deep edges for controls, shallow edges for paper and
   no edge for status. Gold means the main action. Red means time or trouble.
   A new font would change less than these fixes.

## Where to spend the effort

Ranked by what players will see, not dependency order. Small = local markup
or style; medium = several states and breakpoints; large = work shared with
another screen, the room or the camera. Estimates assume the underlying
room, drawing and racing features are already merged.

| Rank | Change | Effort | Test it by watching a player |
|---|---|---|---|
| 1 | Full-size replay with keyboard-safe guesses, a private near miss and a public solve | Large | Can they try again without dismissing the keyboard or seeing the answer? |
| 2 | A drawing becoming clay on the title, framed by the current world | Medium | Before pressing Play, can they say what happens to their drawing? |
| 3 | Clear the road and simplify the race controls | Large | Can they see the next hazard while steering and pressing Jump? |
| 4 | A five-place finish with paired artwork and a clean picture to share | Medium | Can they find their own entry, vote and save it without reading a table heading? |
| 5 | Five persistent faces and a room code readable across a table | Medium | Can they find the same friend after the order changes, even in greyscale? |
| 6 | Two short tool rows and More on the drawing board | Small | Can they undo without swiping through the tools? |
| 7 | Consistent press depth, restrained sound cues and type sizes | Small | With sound off, can they still tell a press, a mistake and a solve apart? |

Keep the camp's face-height camera, soft contact shadows, short coach lines
and physical comedy. Keep the canyon's turquoise beetle and the mountain's
red gondola. They read from across the room. Leave the bulbs, gifts, holly
and hats for a seasonal event.
