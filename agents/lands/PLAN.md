# Jungle and candy implementation plan

**Goal:** Carry garden and party from the clue to the photo in their own worlds (S6).

**Architecture:** Keep the shared race poses, rig and seeded road builder. Make the new toys and roadside models with the existing Clay tools, rather than downloading two more model libraries. Use the camp painter for the share backdrop too.

**Stack:** Three, React, Canvas, Node, MuJoCo, Playwright.
**Spec:** [Lands brief](BRIEF.md) and [rules](../RULES.md).

## Checks and order

- [x] In `web/tools/worlds-lands.test.mjs` and `tests/heat.mjs`, check jelly precedence, grass ties, course overrides, five distinct kinds, both surfaces, repeatability and road clearance. Watch the new checks fail first.
- [x] Add the four-world rules and cast mapping, fixed routes, seeded recipes and heat selection. Check 300 seeds per new world and run `node tests/mixrace.mjs` for both worlds, 20 seeds each.
- [x] Build the themed models, terrain, light and finish under `web/src/course/scene`. Check that loaded parts fit and that bend clearances hold. Keep the old routes and physics unchanged.
- [x] Pass the world to camp, party, podium, tryout and share. Check solo results too: older callers reduce the world to snow or desert.
- [x] Inspect portrait, landscape and desktop captures, including the finish. Check asset requests on a world change, reduced motion and scene counts. Keep the sheets in `shots/`.
- [x] Run the worlds suite, heat, room rules and TypeScript. Record commands, outputs, sizes and gaps in `PROGRESS.md`.
