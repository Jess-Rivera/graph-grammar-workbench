# Handoff

Updated 2026-12-24, session 20. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only. Help size is in `CLAUDE.md`.
- Jess writes `generate.js` and `populate.js`. Session 20 he asked the AI to write the route plan; that was a one-off.
- "Check" means read the saved file and `live.generated.json` first. Quote code, not line numbers.
- `docs/stories.txt` is Jess's notes. Git commands only.

## State

- Branch `grid-cycle`, pushed. `generate.js` builds the base loop:
  Start, Goal, Gym; box (`margin` 5); Perlin height map (3 octaves); fence on the Start-Goal line, box edge to edge; halves by flood; LL/LS/SS roll (6/6/4); walk A then B by score `(1 + c*stall)*distance + k*height`, toward = lowest, then `pick`; redo up to 5; edge flood finds the inside.
- `heatView` picks what `showHeat` shows. `showHeat` is a workbench helper, Generate tab only.
- `ROUTE_KINDS` is first tuning. Sim: LL about 2x, LS A 2x and B 1.2x, SS 1.3x.

## Calls made for Jess (confirm)

1. All 5 tries fail: keep the last, `console.warn`.
2. Halves by flood, not the cross product.
3. Noise uses `rng` first, so every seed changed.

## Next

1. Run seeds on the canvas, tune `ROUTE_KINDS`. Try lowest score if `pick` looks bad.
2. Story roll after the length roll.
3. Store the inside cells and the props populate needs.
4. `populate.js`: swap `arcOf` for `get(n, 'side')` ('A'/'B'), 16 call sites.

## Open, ask Jess

- redHerringBoss: who places it.
- brawnOrBrain is missing from stories.txt.
- `gymMax` is 9 in generate.js, 12 in the grammar.

## Traps

- Do not set `position` in generate; `walkLoopNodes` does.
- Dev server can serve stale workbench code: hard reload.
- `prefer-const` turns a `let` back into `const` until a line reassigns it.
