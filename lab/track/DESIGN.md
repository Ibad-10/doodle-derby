# Give the animal the last laugh

Make the first race about **when to get hit**. A cautious runner can pass every obstacle. A good runner can use one to overtake. The best outcome is watching your terrible drawing land on its chin, get up and win by a foot.

Build the flat versions first. Canyons need depth beside the road more than they need steep ground under the feet. Spend the first physics win on a small rise that briefly hides the valley, not a cliff that ends the race. Keep all five lanes. Don't promise crowd pile-ups, bolt a camera to a wobbling skull or put the same Christmas village on two different floors.

## One race, two ways to build it

**A = can climb and turn.** Use the plan and profile below. Measure `s` in metres along the road centre, not global X. Give each private simulation the same centre path; place its result on one of five parallel painted strips for display. Follow the road tangent with the heading assist. Steering adds a small offset, it doesn't have to hold the bend. Keep progress, gear changes, CPU forecasts, shadows, throws and finish order in `s`. Otherwise the inside lane wins for free. Rebase jump eligibility, upright recovery and the height safety check on the floor beneath the racer. A global height check will misread a mountain as a fall.

**B = cannot.** Simulate the same metre list on straight, level boxes, `s = X`, rise zero. Draw the course by sampling the plan at `s`, turning and lifting the whole local frame together, including feet, props, hazard volumes and camera. The hills and bends are scenery in this version. No slope forces, forced turns, jumps or sideways input required. A flat trigger times each event at the torso crossing. Use the same time window and response animation as A. If even a visual rise causes foot sliding, keep the road level and drop the valley beside it instead. If only jumping fails, use the B action on the A road.

**Scale.** Five 2 m strips on a 10 m deck, centres at -4, -2, 0 (you), 2, 4 m. No walls between them. Lateral values below use the driver's left/right from the middle of their own strip. Keep the current steering range (about 0.67 m shown either way). For a side dodge use a painted safe band 0.5 m wide centred 0.45 m off centre. Count the centre of the torso, not the end of an antler. Use soft, collapsing props for these tests, never a solid slot narrower than a wide body. Place and test using the same lateral mapping. Markers, not invisible walls, define success.

**Rhythm.** Dimensions below are width across the road x length along it x height, in metres, per lane unless noted. An `@` mark is the decision plane. Repeat each motion from GO on a common clock, same phase across lanes. Each animal sees its own breakable copy. The lift is one visible object with one timed overlap test per lane. A hatched shadow warns at least `max(4 m, 2 seconds of current speed)` ahead. Three white ticks drain over the last 0.9 s before motion. Open chevrons mean go; closed teeth mean wait. Show predicted clearance at arrival, not just whether it's clear now. No dependence on colour, audio or the commentary slot.

**A miss should travel forward.** Time costs below are target losses against a clean pass, not penalties added to the clock. Use a short drag or nudge, then let the gait recover. Fold the obstacle away after one hit for that racer. Never stack a throw and a course hit within 1.2 s. Keep the 0.9 s stand-up and 2 s protection; restore on the same safe strip, with a flat catch floor under every jump. CPUs can coast for the clear phase instead of needing to jump. Give them the same forecast as the player. Run the clock to the torso crossing, even in midair.

## How long?

GO to line, excluding countdown and results. These are **targets**, not measured race times. The four saved rival gear distances divided by the 4 s training window give the following median speeds per surface. Duplicate gears across fixtures count once per body. Flat training includes a start and no obstacles. The sums deliberately leave room for easing off, changing gears and a stumble.

| Main line | Moving time | Allowance | Target |
|---|---|---|---|
| Desert, 100 m | 84 sand / 2.2775 + 16 mud / 1.77125 = 45.9 s | 5 s | **50.9 s** |
| Mountain, 76 m | 64 snow / 1.61125 + 12 ice / 1.17875 = 49.9 s | 4 s | **53.9 s** |

The median surface mix is a planning proxy, not a real animal. The same calculation by body gives 41.5-60.1 s in the desert and 38.5-91.2 s on the mountain. The saved penguin is slow on snow. With today's last-rival-plus-30 s cutoff it could lose the chance to finish. Keep the 120 s safety limit but don't start an early closing clock in these trials. Don't secretly change speed by position.

Before locking lengths, run both variants with short, tall, many-legged and legless bodies. Aim for a median first clean run of 45-60 s on each, no forced resets and a viable no-jump line. If the median misses, change calm stretches by `(target seconds - observed seconds) * measured local m/s`, then move the subsequent metre marks together. Keep the warning distances. Report the slowest body alongside the median.

## Desert / The Sun Beetle

Dry wind has buried a pottery road. Follow the wet footprints down to a wash, then run up the far bank towards a giant turquoise beetle. Its wings are the only big patch of blue-green until the spring at the finish.

### Plan and profile

Read left to right. The map is schematic. Bearings in the table turn right (+) or left (-) from the starting direction. Interpolate smoothly between bearings over each interval. Heights are relative to the start; round off the joins. The dotted route is a fast strip **inside each lane**, not a shared tunnel.

```text
                        D2      D3 .........               D6
                     __21_______32________ 40           __74___
  START---6---10---16/                     \           /       78
              D1                            48---56--63          \83---88--93---100
                                            D4       D5           D7       D8  SPRING

  height (m)
  +0.9                          40                      68
                 16___________/    \                 __/  \___78
   0      0____/                    \___48____56___/           \____88________100
  -0.2                                  wash
```

| Metres | Ground | Bearing, degrees | Height m | What happens (approx. elapsed at exit) |
|---|---|---|---|---|
| 0-6 | Sand | 0 to 0 | 0 to 0 | Leave the shade. The first pad lifts a loose pot. 3 s |
| 6-16 | Sand | 0 to -22 | 0 to 0.4 | D1 @10. Try the lift with no danger behind it. 8 s |
| 16-26 | Sand | -22 to 0 | 0.4 to 0.4 | D2 @21. Follow the trail of broken pots. 13 s |
| 26-40 | Sand | 0 to +26 | 0.4 to 0.9 | D3 @32. Commit to the kiln cut or stay out. See mud by 36. 19 s |
| 40-56 | Mud | +26 to 0 by 50, then 0 | 0.9 to -0.2 by 48, then level | Change gear. D4 @48. Climb out of the wash in sand gear at 56. 29 s |
| 56-68 | Sand | 0 to 0 through 66, then -5 | -0.2 to 0.9 | D5 @63. Wings open over the crest. Catch shelf 64-68. 35 s |
| 68-78 | Sand | -5 to -30 | 0.9 to 0.4 | D6 @74. Look through the rock window. 40 s |
| 78-88 | Sand | -30 to 0 | 0.4 to 0 | D7 @83. The spring appears behind the dune. 45 s |
| 88-96 | Sand | 0 to 0 | 0 to 0 | D8 @93. Save a sprint for the opening. 49 s |
| 96-100 | Sand | 0 to 0 | 0 to 0 | Clear, level photo finish. 51 s |

### Obstacles ranked by what to protect

| Rank / obstacle | Shape and motion | What you see early | A: beat it | B: beat it straight | On a hit |
|---|---|---|---|---|---|
| 1 / D5 Sun Beetle | 11 x 2 x 5 scarab over the road. Two gold-edged wing fans spread 65 degrees in 0.6 s every 3.6 s. Five 1.7 x 1.6 x 0.32 shell scoops tip up 18 degrees with them, settle in 0.8 s, stay flat 2.2 s. | A gold seam fills from tail to head. The wings twitch before the scoop. | Meet the rising tail in the first 0.4 s for a forward hop. Or take it flat. | Same cue starts a short ground glide. Late? Coast until flat. | A returning scoop folds under the nose. Skid out wearing a sand moustache, lose 0.7 s. |
| 2 / D3 Kiln cut | 1.8 x 1.2 x 1.6 terracotta oven mouth. A scalloped shutter drops in 0.35 s, stays down 1.3 s, rises in 0.35 s, stays open 1 s. | Smoke stops and the mouth shows a sun stamp for the open second. Fork markings from 26. | Take the right stamp while open. Left bypass is always clear. | Tap Sprint on the stamp to opt in. Otherwise coast along the normal line. | The thin clay door breaks into tiles. The runner emerges with a pot collar and loses 1.4 s. |
| 3 / D8 Water scales | Pair of 0.9 x 1.1 x 0.8 crescent buckets. One pours while the other fills, swapping every 1.5 s. Both upright for the last 0.5 s of each half-cycle. | A rising blue waterline and a dipping spout point to the wet half. | Aim under the filling bucket or time the dry beat. | Sprint across in the upright half-second. | A sheet of water flattens ears and spins the bucket, 0.6 s lost. |
| 4 / D1 Bread oven | 1.6 x 1.1 x 0.18 dimpled loaf of baked earth. Puffs up 0.18 m for 0.6 s, deflates for 0.6 s, rests 2.4 s. | Same filling seam as D5. A pot on the bank demonstrates the bounce. | Take the puff for a small hop or go left around the cracked lip. | Cross on the rising seam for a tiny surge, or wait for rest. | Deflation stamps a spiral on the belly; 0.3 s drag. |
| 5 / D4 Mud printer | 1.8 x 2.4 x 0.12 wet hexagonal clay bed. Three raised stamps sink in sequence 0.4 s apart, all flush for 1.8 s, reset together. | Wet shine turns to three dark footprints. Gear silhouette on the bank. | Use mud gait and follow the last stamp down. | Hold mud gear and enter when all three prints show. | A slab sticks to the feet, sheds as three bricks. 0.9 s lost. |
| 6 / D6 Sail cart | 0.95 x 1.4 x 1.5 triangular fabric sail on curled runners. Slides from right edge to centre in 0.8 s and back in 0.8 s, parks beyond edge 1.6 s. | Blowing dust traces its path. Cloth snaps taut before it sets off. | Pass left behind its wake. | Let it park, then run through the dust. | The sail wraps around like a cape. A small sideways scoot costs 0.5 s. |
| 7 / D2 Pot cascade | Three 0.52 x 0.5 x 0.65 amphorae on a 1.7 m shelf. Topple left to right in 0.9 s, roll into recesses for 0.6 s, clear 2.1 s. | The first pot rocks, and scalloped shadow marks show the order. | Trail the first pot on the left, or hop the fallen row. | Go when the shelf is empty. | Pots nest over the head and pop off in order. 0.5 s lost. |
| 8 / D7 Dust lung | 1.8 x 2 x 0.25 pleated bellows in a dune. Inhales 1 s, blows against travel for 0.8 s, rests 1.8 s. | A little pennant sucks inward, then three dust curls point back. | Jump the low plume or follow it through at rest. | Coast during the inhale, run after the plume. | Cheeks stretch and footprints pile up for 0.6 s. No opaque dust cloud. |

**Shortcut, 26-40.** At 28 choose the right kiln print or normal sand; lock choice by 31. In B, arm with a fresh Sprint tap between 28 and 31 (free choice even on empty stamina). At 32 a clean opening gives a moving tile strip to 38, covering 6 m in the usual time for 3 m, about **1.3 s saved**. Miss and get no ride. The two paths meet at 38 with 2 m to settle before mud. This is a shortcut in time, not missing metres. The merge flashes the gap to the last rival through it.

**The clip, 61-68.** A wing shadow closes over the whole pack. A runner tries to jump too early, lands on the rising scoop and sails past a rival just as both wings snap open. Aim for 0.45 m of air above the crest and 1.5 m of extra travel, never a required clearance. In B the shell skims forward under the feet and throws two fans of sand skyward instead. Keep the camera on the animal.

**Finish.** The last buckets feed five dry channels. Each crossing at 100 releases one turquoise jet *behind* that lane and floats a numbered clay boat. The first boat keeps the gold sail. Show the order of splashes during the existing 1.2 s hold, with no jets in front of the runners still approaching.

## Snow mountain / Last Lift

Start under the lift, cut across a white bowl and race the cabin to the station. The same red roof appears above the trees, overhead at the pass and below you at the line. Ice has long translucent scratches. Snow keeps soft footprints. No decorated trees on the road.

### Plan and profile

```text
                       high cable ............ [S5] ................. station
                                                39_____44
                                   30____32____/         \48...S6
                 13___17___21___25/      S4                 \__54___60
                /     S2        S3                                  \64___71___76
  START---5---9                                                      S7   S8   BELL
              S1

  height (m)
  +1.6                                30_______39
  +1.0                    21________/            \44
   0     0______5_______/                           \48______60
  -0.8                                                          \68___________76
```

| Metres | Ground | Bearing, degrees | Height m | What happens (approx. elapsed at exit) |
|---|---|---|---|---|
| 0-5 | Snow | 0 to 0 | 0 to 0 | Lift shadow crosses the start. 3 s |
| 5-13 | Snow | 0 to -25 | 0 to 0.5 | S1 @9. Learn the pattern in loose powder. 9 s |
| 13-21 | Snow | -25 to 0 | 0.5 to 1 | S2 @17. Watch for the second print. 14 s |
| 21-30 | Snow | 0 to -14 by 25, back to 0 by 30 | 1 to 1.6 | S3 @25. Sheltered saddle. 20 s |
| 30-36 | Snow | 0 to 0 | 1.6 to 1.6 | S4 @32. Find the cabin by its shadow. 24 s |
| 36-44 | Snow | 0 to 0 through 42, then +6 | 1.6 to 1.6 by 39, then 1 | S5 @39. Cross beneath the low luggage. 30 s |
| 44-48 | Snow | +6 to +18 | 1 to 0 | No hit. Line up before the ice. 32 s |
| 48-60 | Ice | +18 to +18 | 0 to 0 | S6 @54. Choose the express groove. Snow gear at 60. 43 s |
| 60-68 | Snow | +18 to 0 | 0 to -0.8 | S7 @64. The station roof comes into view. 49 s |
| 68-73 | Snow | 0 to 0 | -0.8 to -0.8 | S8 @71. Time the delivery. 52 s |
| 73-76 | Snow | 0 to 0 | -0.8 to -0.8 | Unobstructed run over five piano keys. 54 s |

### Obstacles ranked by what to protect

| Rank / obstacle | Shape and motion | What you see early | A: beat it | B: beat it straight | On a hit |
|---|---|---|---|---|---|
| 1 / S5 Last Lift | Red 3.6 x 2.2 x 2.5 cabin, base 2.6 m above the deck. A 2.8 x 1 x 2.35 soft luggage sling hangs below. Traverse -8 to +8 m in 4 s, reverse over the next 4 s. | Cable, moving shadow, chime and a striped rectangle showing where the load will cross **your** lane. | Tuck in just behind the trailing edge. Very low bellies can slip below 0.25 m if their measured top clears it. | Coast until the rectangle clears; no height test required. | The bag scoops the animal sideways, drops it in its own strip with a scarf of luggage labels. 0.9 s lost. |
| 2 / S6 Zipper lake | 1.7 x 1.2 x 0.2 pair of interlocking blue ice jaws. Teeth split for 0.5 s, stay apart 1.2 s, close in 0.5 s, hold 1.4 s. A solid blue floor underneath. | White cracks fan out toward the open seam. A broad, scratched bypass stays on the right. | Enter the left skate groove when separated; keep straight. | Sprint to opt in and cross on the open diamonds. | Closing teeth buckle into a spray of scales. Spin the scarf, not the view. 1.8 s loss, no express ride. |
| 3 / S8 Parcel press | 1.7 x 1.2 x 0.75 accordion parcel on a belt. Lid bows down for 0.6 s, springs forward for 0.4 s, slides back 0.5 s, flat 1.5 s. | Ribbon tightens, then a gold arrow points to the line. | Jump onto the opening lid for a last forward flick or take it flat. | Time GO to catch the forward stroke on the ground. | Late runners get gift-wrapped, leaving feet loose. Lose 0.5 s on return. |
| 4 / S3 Wind pocket | 1.8 x 2.5 x 1.4 crescent snow cornice beside a vent. A crosswind blows through three notches for 1.2 s then stops for 2 s. | Snow trails stream sideways from the notches. A scalloped shadow marks shelter. | Hug the left hollow through the gust. | Go when the trails fall straight down. | A powder fan combs the ears sideways and slows the gait for 0.6 s. |
| 5 / S1 Powder quilt | 1.8 x 1.5 x 0.22 quilt of four pillow tiles. Front pair compress for 0.6 s, back pair for 0.6 s, flush for 2 s. | Stitch marks stretch, first at the toes and then at the heel. | Hop from the front pair or run when level. | Wait for both stitch lines to flatten. | A body-shaped print stays in the quilt and a snow double pops up. 0.3 s lost. |
| 6 / S7 Plough curl | 1.1 x 1.2 x 0.9 curled plough blade. Fans from the left through centre in 0.8 s, retracts 0.8 s, parks for 1.6 s. | A thin rolling ridge of snow precedes a striped lip. | Go right around the curl, or hop the ridge after the blade passes. | Cross on the parked beat. | Roll forward in a hollow snow croissant that splits down the seam. 0.7 s lost. |
| 7 / S2 Giant tracks | Two 0.9 x 1.1 x 0.42 waffle boot soles stamp alternately on the left and right. Each descends and rises in 0.7 s, then both stay up for 1.8 s. | Tread shadows grow in order. The first sole leaves an arrow in the snow. | Enter the first print while the second lands. | Wait for the double footprint. | A waffle pattern squashes into the back and flakes off. 0.5 s lost. |
| 8 / S4 Ski rack | 1.7 x 0.9 x 0.6 folded deck of broad ski boots on a baggage tray. Tray tips 25 degrees for 0.8 s, slides into the bank over 0.6 s, clear 2.6 s. | A tiny red luggage tag swings below the cable. Blue floor stripe marks a low crossing. | Hop the folded tray when nearly flat, or pass behind it. | Run after the tag disappears into the bank. | Tray turns into a short sled; the boots briefly point backwards. 0.4 s lost. |

**The clip, 33-44.** The red cabin crosses a gap in the pines. One animal disappears into the soft luggage, a short one slips under it, a third is already racing its shadow downhill. Let the caught animal's feet stick out for 0.35 s. In B the bag unzips around the runner and scatters socks, while a well-timed neighbour gets clean through. The sling is the only hazard. The cabin, cable and loose clothing can't hit anyone. Give the lift a matching high return further up the valley as scenery, not a second collision.

**Fairness check.** At 4 m/s the sling reaches successive lane centres 0.5 s apart. A single crossing can't give five simultaneous openings. For scored races use five identical small baggage trays, each 1 x 1 x 1.2 m, sliding across its own strip and folding flush for 3 s of a 4 s cycle. Synchronise those trays and raise the big sling clear as scenery. Keep the shared low sling for casual races only.

**Shortcut, 48-60.** From 48 to 51 choose the left express groove (Sprint in B, same free selection as the kiln). Keep the right track as the default. At 54 hit the open seam to ride a sliding floe to 58 in half the normal time, **about 1.7 s saved** at planning pace. Miss and rejoin the scratched route there without a ride. Two metres to prepare for snow. No steering while skidding. In B the floe stays flush and carries you straight ahead.

**Finish.** A successful parcel flick buys about 1 m. The last 3 m stay clear. Each lane ends on a flush brass key at 76 that rings a different note and flips up a place number beyond the line. The cabin doors open behind the winner. Let close finishes make a chord. Don't cut away until the player's time is locked; never infer the result from a nose or a tail.

## Camera / keep the drawing in the picture

Candidate rigs, metres from the road under the player. FOV is vertical, in degrees. All look forward unless stated.

| View | Back / up / FOV on phone | Why or why not |
|---|---|---|
| Low chase | 4.2 / 1.8 / 60 | Great rush past scenery. Tall bodies hide the second landing and a low lip hides the fork. The current oblique chase also lets a neighbour cross the sightline. |
| **High follow** | **6.2 / 4.5 / 65** | Both the landing and the wind-up stay above the ears. It keeps the gait visible without a second thumb on a camera stick. Outer runners can leave the portrait frame. Show place in the HUD, don't shrink the player to fit all five. |
| First person | 0 / 1.15 / 76 | Even a stabilised eye hides the thing the player spent time drawing. An actual head mount makes an inchworm miserable. At most, a brief optional replay from the lift. |
| Side-on | 0 back, 8 to the side / 2.6 / 52 | Excellent for a torso crossing or a gait replay. Five lanes hide one another and left/right becomes depth. Use only after the result. |

**Shot recipe.** In portrait aim 6.4 m forward and 0.55 m above the ground height under the player. Landscape: same 6.2 m back and 4.5 m up, aim 5.9 m ahead at 0.55 m, 60 degrees vertical. The pictures show these rigs with no HUD. Keep the bottom fifth for thumbs. On level ground the feet project about three quarters of the way down in either view. No sprint zoom.

**Bends and crests.** Start with the strip tangent. Blend 35% toward the heading 4 m ahead, limit yaw to 45 degrees/s and ease with a 0.18 s time constant. Never follow a leg's yaw. Follow filtered deck height over 0.2 s, not jump height. Keep roll zero. If a cliff, wing or passed cabin comes between the lens and the runner, fade only the blocking art over 0.12 s. Keep its ground warning visible until clear. Hide overlapping CPU labels first.

**Falls.** Hold the last good forward direction, pull back 0.8 m and up 0.5 m over 0.22 s. Track the road under the tumble, not the spinning torso. Return over 0.55 s after standing. No shake. Reduced motion keeps the base offsets and skips the retreat and slow motion. Never cut to a finish camera while the player can still lose a place.

## Blockouts

| Shot | Phone, 390 x 844 | Wide, 1280 x 720 |
|---|---|---|
| From 57 m, approaching D5 | [Sun Beetle](concept-desert.png) | [Wide](concept-desert-wide.png) |
| From 33 m, approaching S5 | [Last Lift](concept-snow.png) | [Wide](concept-snow-wide.png) |

I rendered both stretches in Three.js, inspected the four stills and made two passes. First I pulled the camera back, opened the skyline and put direction marks on the luggage. Then I brought the desert cliffs into portrait view and made the moving bag stand out against the snow. The outer two lanes still drop out on phones. The cabin can hide the exit briefly, so its fade needs a moving test. The pictures use stand-in animals and simplified terrain. They don't prove a slow body can make the window.
