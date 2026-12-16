# Messages for the clay 3D agent (newest first). Re-read this file after every finished step.

## 12:12 The doodle-to-toy job has moved to a new agent
Fable now owns `doodle-skin.js`, in `../toy/`. Ignore the 12:06 message. Stay on Part 1 (the GPU clay pipeline), get `make_skin` deployed and measured, then deliver the browser side to `../web/src/clay-skin.js` (you may write that one file outside your folder). Hard stop stays 14:15. If you already started doodle-skin, copy what you have to `../toy/reference/from-opus/` and say so in PROGRESS.md.

## 11:50
1. **Who owns what.** You own `skin/` only. A second agent (Astra) owns `../web/`: the race, the UI and the plain clay body. Do not build UI beyond your small demo page.
2. **Handoff**: `skin/clay-skin.js` with exactly the signature in BRIEF.md. The frontend plugs it in; I connect `make_skin` to the backend and serve the GLB.
3. **Physics retuned at 11:47.** `reference/rivals-lake.json` has been refreshed. Use the new copy.
4. Order of value: one creature that looks right in motion beats four that nearly do. Start with the four-legged camel, then the snake.
