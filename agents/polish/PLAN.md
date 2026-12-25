# Screen polish implementation plan

**Goal:** Make the existing sketchbook game easier to play on phones and bring the pack closer on desktop.
**Approach:** Work inline from BRIEF.md and RULES.md. Keep the navy ink, taped paper, yellow action buttons and clay. Use offline mesh repair, the existing Three.js camera, and CSS transforms on the podium pictures. No new runtime dependencies.

- [x] Capture the actual screens with Playwright in one local browser. Use room messages for the lobby and staged results for repeatable places. Inspect portrait, landscape and desktop sheets. Rank the problems.
- [x] Check the spider's bounds, seam closure and layout. Replace the hat with a rounded crown, preserve +X and the painted body, and run the two stage recorders. Check race, title and podium.
- [x] Test the projected opening pack and podium roles, including one racer and reduced motion. Adjust `direct()` and the safe area without covering the paper, logo or buttons. Check both worlds.
- [x] Fix the top ten issues in the permitted views and styles. Check long names, short landscape, gallery export, share picture and licence links. Capture after sheets and inspect once more.
- [x] Run `node tests/stage.mjs`, `node tests/draw.mjs` and `npx tsc --noEmit` (web). Record results, sizes and limits in PROGRESS.md.
