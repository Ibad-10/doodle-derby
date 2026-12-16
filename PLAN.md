# Plan: the doodle race with an AI coach

**Pitch:** Solve the riddle by drawing a creature. An AI coach works out how that body should move, testing ideas as parallel Modal jobs. Then you drive it yourself, live, against rivals.

**How it fits together:** the gaits the coach trains on Modal become the player's gears. A gait that wins on sand can lose on ice, so you shift gear as the track changes. Racing runs MuJoCo in the player's browser, so it costs no Modal credit.

## Must have (in build order)

| # | Feature | Done when |
|---|---|---|
| 1 | Shared body builder and gaits (trot, hop, wide, inchworm, slither) | The same body XML and gait maths run in Python and in the browser |
| 2 | `gait_try` on Modal, one job per try | Parallel jobs return distance, training falls, slip and tilt |
| 3 | Coach agent (Mistral): plan, launch, read results, revise, pick gears | Its log differs across 3 bodies and 2 worlds; fixed rules take over if the model fails |
| 4 | Riddle card and 45-second drawing canvas | Produces a PNG of the doodle |
| 5 | Doodle reader (Mistral vision): blind guess and body plan | Validated body plan for 0, 2, 4, 6 and 8 legs |
| 6 | Live race: player controls throttle, steering, gear and jump | A player can win or lose through their own driving |
| 7 | Coach panel: decision, Modal job, result, in order | Visible while training |
| 8 | Top-quality papercraft UI, with the doodle worn by the creature | Looks good in the video |
| 9 | Deployed and scaling to zero, README, 2-minute video | Opens on a machine that is not ours |

## Should have (in order)

1. Voiced roasts (ElevenLabs): of the drawing, then live in the race. Captions always show; voice is optional.
2. Coach talks back after the race: one redesign tip, redraw, rematch.
3. CPU rivals made from real Quick, Draw! doodles, saved and labelled CPU.
4. Mixed track: sand, then ice, so gears matter.
5. "Why you won or lost" card.
6. Proof chart: coach against blind search on equal compute.

## Nice to have (in order)

1. Clay 3D body (FLUX.2 klein and Stable Fast 3D on a Modal GPU).
2. Clone grid: watch many attempts fall over, then one walk.
3. Track hazards: cracking ice, gusts, snowballs to dodge.
4. Player gives the coach advice in plain words ("stay low!").
5. Shareable creature card and link, so a friend can race your creature.
6. Daily riddle and leaderboard.
7. Live multiplayer.

## Cost rules

- Every function scales to zero. Never set `min_containers` above 0 outside a live demo.
- The race and CPU rivals use no Modal compute.
- Cap rounds, tries and container count per drawing, and rate-limit the public endpoint.
- Set a workspace budget in the Modal dashboard before 17 December.

## Clock (London)

- 12:30: coach loop works on Modal
- 13:30: drawing to live race works end to end; decide on clay 3D here
- 14:45: voice, rivals, rematch
- 15:15: feature freeze, record video
- 16:00: submit (Ibad submits)
