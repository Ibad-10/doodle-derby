# Doodle Derby

Draw anything. An AI coach works out what body you drew, teaches it to walk on Modal in about half a minute, and then you drive it in a race over sand, snow and ice.

Play it: https://doodle-derby-six.vercel.app

Built in one day at the Pre-Christmas Hack, Imperial College London, 16 December 2026, for the Modal track.

## The Modal track in three lines

- **What the agent decides:** which movements to test for the body you drew, on which surface, with which settings, and which result to build on next. It gives a reason for every job.
- **What runs on Modal:** up to 14 training jobs per drawing, each in its own container. They start together, often in several regions. A GPU job sculpts the drawing at the same time.
- **What comes back:** distance, falls, wobble and foot slip for each job. The coach reads them, says what surprised it, and plans round two.

Here is part of a real session. The coach took the drawing for a lizard. The full log is in `web/public/fixtures/workshop.json`, which is also the offline demo.

| Step | What the notebook shows |
|---|---|
| Coach decides | "This lizard has four short legs. I think trot and ripple will work best on sand and ice. I am unsure if bound can beat them." |
| Runs on Modal | Eight jobs. One asks: "Does ripple beat trot here?" |
| Comes back | On sand, ripple covers 7.78 m, trot 6.24 m and bound 4.78 m |
| Coach decides again | "On ice, ripple and trot tie but slip a lot. I wonder if more crouch or stance helps grip." |
| Runs on Modal | Six more jobs. One builds on the 7.78 m run and asks: "Does deeper crouch help sand grip?" |
| Comes back | 10.03 m, with no falls. That becomes the sand gear |

## What happens when you press Done

1. A vision model looks at the drawing and proposes a body: how many legs, how long, how heavy, neck, tail. Code checks every number before it is used. If the coach miscounts the legs, you can correct it.
2. The coach plans up to eight training experiments, such as "trot on sand, knees bent, fast rhythm", and says why it chose them.
3. Each experiment is a separate Modal job. An optimiser spends about 170 attempts learning that movement in a physics simulator, then reports distance, falls, wobble and foot slip.
4. The coach reads those numbers and plans up to six more jobs. It can build on an earlier result, or drop an idea that failed.
5. The best gait for each surface becomes one of your gears. You steer, jump, sprint, throw snowballs and change gear when the ground changes.
6. After the race the coach explains why you won or lost, from your split times and its own training notes.

## What the agent decides, and what code decides

| The coach (Mistral) | Code |
|---|---|
| What the drawing is and what body fits it | Limits on every body measurement |
| Which movement styles to test, on which surface | Which styles are possible for that body |
| Which earlier result to build on, and what to change | Which gait wins, by measured distance |
| What to tell you afterwards | The time budget, spending limits and rule-book fallback |

If the model does not answer, a simple rule book plans the experiments and the notebook says so.

## Does the coach beat luck?

We gave the coach and a random planner the same bodies, the same number of Modal jobs and the same optimiser. The coach's gaits went further in 17 of 20 runs, with a median gain of 27%. The results are in `proof.json`, and `server/proof.py` repeats the test.

The coach's instructions include notes taken from 504 earlier training jobs on other bodies. Before we added those notes it won only 12 of 20, with a 10% gain.

## What runs on Modal

| Function | Job |
|---|---|
| `gait_try` | One training experiment on 4 CPU cores. The coach starts several at once |
| `coach_run` | The agent loop for one drawing |
| `web` | The public API |
| `make_skin` | Turns the doodle into a clay picture, then a 3D model, on an L40S GPU |

All of them scale to zero when nobody is playing. Memory snapshots keep the wake-up short.

The race runs in your browser with the same MuJoCo version that Modal trains with. `tests/parity.mjs` replays eight trained gaits in the browser, and each one covers the same distance as it did on Modal, to the centimetre.

## Limits worth knowing

- The three rivals are computer players, marked CPU. They were trained on Modal in the same way, from real Quick, Draw! doodles.
- Legs swing to a learned rhythm. The creature does not see obstacles, so steering and jumping are up to you.
- The simulator adds some balance help, or most doodles would fall over at once.
- A racer that gets nowhere for over a second feels a growing tailwind, so a wrong gear is slow but never a dead end.
- A car gets short legs. Wheels would make every track the same.
- Race times come from the browser. The server rejects impossible ones, but it cannot prove the rest.
- There are daily and hourly limits on training and voices, because the game is public.

## Run it yourself

You need Node, [uv](https://docs.astral.sh/uv/), a Modal account, and a `.env` file with `MISTRAL_API_KEY` and `ELEVENLABS_API_KEY`.

```sh
uvx --with fastapi --with httpx modal deploy server/app.py
cd web && npm install && npm run dev
```

Set `VITE_API_URL` to your own API address when you build the frontend. The sculptor in `skin/app.py` is a separate, optional app. It needs a Modal secret named `huggingface`, with a token that has access to Stable Fast 3D.

Tests:

```sh
python -m pytest tests     # body limits, coach loop, spending limits
node tests/parity.mjs      # browser physics against Modal
node tests/race.mjs        # every rival finishes an obstacle race
```

## Where things are

- `server/`: simulator, coach agent and Modal app
- `web/`: the game, in React and Three.js
- `toy/`: turns the drawing into a 3D toy in the browser
- `skin/`: turns the drawing into a clay sculpture on a GPU
- `qa/` and `review/`: bug log and code review

## How it was built

AI coding agents wrote most of the code during the day: Claude Code on the backend and physics, and Devin CLI sessions on the frontend, the toys, the sculptor, testing and review. Their briefs and progress logs are in each folder.

## Credits

- Doodles for the rivals: [Quick, Draw! dataset](https://github.com/googlecreativelab/quickdraw-dataset), Google, CC BY 4.0
- Physics: [MuJoCo](https://mujoco.org), Apache 2.0
- Drawing reader and coach: Mistral. Voices and animal sounds: ElevenLabs
- Clay pictures: FLUX.2 klein 4B, Black Forest Labs, Apache 2.0
- 3D models: Stable Fast 3D, with TripoSR as a fallback. Powered by Stability AI
- Scenery, interface sounds, lighting and fonts: see [web/CREDITS.md](web/CREDITS.md)
