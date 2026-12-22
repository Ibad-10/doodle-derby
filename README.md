<p align="center">
  <img src="web/public/favicon.svg" width="84" alt="Doodle Derby badge: two letter Ds" />
</p>

<h1 align="center">Doodle Derby</h1>

<p align="center"><b>If you can draw it, you can race it.</b><br/>
Draw a creature. An AI coach teaches it to walk on Modal in about half a minute. Then you drive it,<br/>while a commentator insults your drawing.</p>

<p align="center">
  <a href="https://doodle-derby-six.vercel.app"><b>Play it live</b></a> ·
  <a href="#track-1-how-we-use-modal">How we use Modal</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#does-the-coach-beat-luck">Proof</a>
</p>

<p align="center">
  <img src="docs/images/title.jpg" width="100%" alt="Title page: clay animals race through swinging baubles and candy canes" />
</p>

Built in one day at the Pre-Christmas Hack, Imperial College London, 16 December 2026, for **Track 1: best AI agent built using Modal**.

## From doodle to racer

<p align="center">
  <img src="docs/images/reindeer-drawing.png" width="32%" alt="A wobbly orange reindeer drawn by hand, with blue snowflakes around it" />
  <img src="docs/images/reindeer-clay.jpg" width="32%" alt="The same reindeer as an orange clay toy with blue antlers" />
  <img src="docs/images/race.jpg" width="32%" alt="Another drawn reindeer racing a penguin across grass towards the mud" />
</p>

The first picture is a real drawing from the day, snowflakes included. The game cut out the animal and sculpted it in clay on a GPU. The race shows a second reindeer, drawn the same way, using the walk it learned for that body.

## What you do

| | |
|---|---|
| **Read the riddle** | Each one hints at the track. "Snow on its toes, then ice under its tummy. Who would enjoy that?" Long legs or a belly? You decide. |
| **Draw** | 90 seconds, 18 colours, fill, five brush sizes, shapes, mirror and undo. |
| **Watch the coach** | It guesses what you drew, roasts it, picks experiments and shows every result as it comes back from Modal. |
| **Race** | Steer, jump, sprint and throw snowballs. Each surface needs its own gear, and each gear is a walk the coach found. |
| **Keep it** | "My creatures" shows your drawings next to their 3D models. Guests keep them in their browser and need no sign-up. With an optional account, your drawings, 3D models and race times follow you to any device. |

<p align="center">
  <img src="docs/images/draw.jpg" width="49%" alt="The drawing board with tools, colours and a countdown" />
  <img src="docs/images/coach.jpg" width="49%" alt="The coach's notebook: what it decides, what runs on Modal, what comes back" />
</p>
<p align="center">
  <img src="docs/images/podium.jpg" width="49%" alt="The podium after a race" />
  <img src="docs/images/shelf.jpg" width="49%" alt="My creatures: drawings next to their 3D models" />
</p>

Six tracks mix sand, snow, ice, grass, mud and jelly. Each surface has its own grip, drag and softness in the simulator. Splashes, grains and footprints are visual effects on top.

## Track 1: how we use Modal

The brief: *"Give an agent a real task and use Modal to run part of the work. Show what the agent decides, what runs on Modal and what comes back."*

The task is to find a good walk for a body nobody has seen before, on two or three surfaces, while a player waits.

- **What the agent decides:** which movements to test for this body, on which surface, with which settings, and which result to build on next. It gives a reason for every job.
- **What runs on Modal:** up to 14 training jobs per drawing, each in its own container. They start together, often in several regions. A GPU job sculpts the drawing at the same time.
- **What comes back:** distance, falls, wobble, lean and foot slip for each job. The coach reads them, says what surprised it, and plans round two.

The game shows these as three columns, live. Here is part of a real session, where the coach took the drawing for a lizard:

| Step | What the notebook shows |
|---|---|
| Coach decides | "This lizard has four short legs. I think trot and ripple will work best on sand and ice. I am unsure if bound can beat them." |
| Runs on Modal | Eight jobs. One asks: "Does ripple beat trot here?" |
| Comes back | On sand, ripple covers 7.78 m, trot 6.24 m and bound 4.78 m |
| Coach decides again | "On ice, ripple and trot tie but slip a lot. I wonder if more crouch or stance helps grip." |
| Runs on Modal | Six more jobs. One builds on the 7.78 m run and asks: "Does deeper crouch help sand grip?" |
| Comes back | 10.03 m, with no falls. That becomes the sand gear |

The full log is in `web/public/fixtures/workshop.json`, which is also the offline demo.

### Every Modal function

| Function | Job | Runs on |
|---|---|---|
| `gait_try` | One experiment: an optimiser makes about 170 attempts at one movement in MuJoCo | 4 CPU cores, several at once |
| `coach_run` | The agent loop for one drawing: plan, start jobs, read results, plan again | A small CPU container |
| `make_skin` | Cut-out doodle to clay picture (FLUX.2 klein 4B) to 3D model (Stable Fast 3D) | L40S GPU |
| `web` | The public API, which also asks ElevenLabs for the voices | A small CPU container |

Creatures, progress events and the leaderboard live in a Modal Dict. Everything scales to zero when nobody plays, and memory snapshots shorten the wake-up. The GPU wakes while you are still drawing, so the clay is usually ready by the race.

### Why this needs Modal

One after another, 14 experiments would keep a player waiting for minutes. Started together they take seconds, and the agent still has time to read the first round and change its mind.

## Architecture

```mermaid
flowchart LR
  P([Player draws]) --> W[React and Three.js game<br/>on Vercel]
  W -->|drawing| API
  subgraph MODAL [Modal]
    API[web<br/>public API]:::m --> C[coach_run<br/>agent loop]:::m
    C -->|round 1: up to 8 jobs<br/>round 2: up to 6| G[gait_try<br/>4 CPU cores each]:::m
    G -->|distance, falls, lean, slip| C
    C --> S[make_skin<br/>L40S GPU]:::m
    C --> D[(Dict<br/>events, creatures, scores)]:::m
    S --> D
    D --> API
  end
  C <-->|reads the drawing, plans, explains| M[Mistral]
  API <-->|commentary, sounds| E[ElevenLabs]
  API -->|gears, clay model, log| W
  W --> R([Race in the browser<br/>MuJoCo WebAssembly])
  classDef m fill:#1f6f43,color:#fff,stroke:#0d3f25
```

```mermaid
sequenceDiagram
  participant You
  participant Coach as Coach agent
  participant Modal as Modal containers
  You->>Coach: drawing and track
  Coach->>Coach: cut out the creature, guess the body
  Coach->>Modal: sculpt it (GPU)
  Coach->>Modal: round 1, up to 8 experiments with reasons
  Modal-->>Coach: distance, falls, lean, slip
  Coach->>Coach: what was surprising? what next?
  Coach->>Modal: round 2, up to 6 that build on the best
  Modal-->>Coach: results
  Coach-->>You: one gear per surface
  Modal-->>You: clay model
  You->>You: race
```

The race runs in your browser with the same MuJoCo version that Modal trains with. `tests/parity.mjs` replays eight trained walks in the browser, and each one covers the same distance as it did on Modal, to the centimetre.

## What the agent decides, and what code decides

| The coach (Mistral) | Code |
|---|---|
| What the drawing is and what body fits it | Limits on every body measurement |
| Which movement styles to test, on which surface | Which styles are possible for that body |
| Which earlier result to build on, and what to change | Which gait wins, by measured distance |
| What to tell you afterwards | The time budget, spending limits and rule-book fallback |

If the model does not answer, a simple rule book plans the experiments and the notebook says so.

## Does the coach beat luck?

We gave the coach and a random planner the same bodies, the same number of Modal jobs and the same optimiser. The coach's gaits went further in 17 of 20 runs, with a median gain of 29%. The results are in `proof.json`, and `server/proof.py` repeats the test.

The coach's instructions include notes taken from 504 earlier training jobs on other bodies. Before we added those notes it won only 12 of 20, with a 10% gain.

## Limits worth knowing

- The three rivals are computer players, marked CPU. They were trained on Modal in the same way, from real Quick, Draw! doodles.
- Legs swing to a learned rhythm. The creature does not see obstacles, so steering and jumping are up to you.
- The simulator adds some balance help, or most doodles would fall over at once.
- A racer that gets nowhere for over a second feels a growing tailwind, so a wrong gear is slow but never a dead end.
- A car gets short legs. Wheels would make every track the same.
- Race times come from the browser. The server rejects impossible ones, but it cannot prove the rest.
- There are daily and hourly limits on training and voices, because the game is public. The voice only reads lines the game or its coach wrote (`web/src/lines.json` holds the fixed ones).
- A leaderboard time needs a race that lasted at least that long on the server's clock, and each race counts once. The race itself runs in the browser, so a determined cheat can still shave seconds off, down to a floor set by the creature's trained speed.

## Run it yourself

You need Node, [uv](https://docs.astral.sh/uv/), a Modal account, and a `.env` file with `MISTRAL_API_KEY` and `ELEVENLABS_API_KEY`.

```sh
uvx --with fastapi --with httpx modal deploy server/app.py
cd web && npm install && npm run dev
```

Set `VITE_API_URL` to your own API address when you build the frontend. For accounts, apply `supabase/migrations` to a Supabase project and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key). Without them the game runs for guests only. The sculptor in `skin/app.py` is a separate, optional app. It needs a Modal secret named `huggingface`, with a token that has access to Stable Fast 3D.

Tests:

```sh
python -m pytest tests     # body limits, coach loop, spending limits
python tests/reader.py      # does the drawing reader name real drawings? asks Mistral, needs .env
node tests/parity.mjs      # browser physics against Modal
node tests/race.mjs        # every rival finishes an obstacle race
node tests/heading.mjs     # rivals run straight and stay upright (the snake's inchworm arches by design and fails this)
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
