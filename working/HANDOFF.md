# Handoff

Updated 2026-12-25, session 22. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only. Help size is in `CLAUDE.md`.
- Jess writes the `generate_*.js` scripts and `populate.js`. The Generate tab picks one. Sessions 20 to 22 the AI coded only when Jess asked.
- "Check" means read the saved file and `live.generated.json` first. Quote code, not line numbers.
- `docs/stories.txt` is Jess's notes. Git commands only. Design calls are his: options, no rulings.

## State

- Branch `grid-cycle`. Loop-first is as session 21: base loop, story roll, daughters. Not run on the canvas yet.
- Growth-first is steps 1 and 2: Poisson-disc sites, Voronoi cells, thin pairs trimmed. The box scales with loop-first's `progress`, half-width 5 to `boxHalfMax` 11. `siteTries` scales with box area.
- Commit `ef28eeb` holds the parked fungal sim. Its maps had 50 to 80 rooms against a target of 20.
- `docs/map-timing.md` has the player types, the Elite Four ramp, corridors at 0 s and a playtest list.

## Next

1. Pick how to prune links on the Voronoi board for a semi-open map: tree plus braid, random walls, noise rock, or regions.
2. Read how PokeSurvivor loads a map: one open area, or one room at a time.
3. Fit the stories and `map-timing.md` to an open map. Time may become path length, not rooms.

## Open, ask Jess

- `boxHalfMax` (11 is a guess). `gymMax` 9 vs 12.
- redHerringBoss: who places it. brawnOrBrain missing from stories.txt.

## Traps

- Do not set `position` in generate. `walkLoopNodes` sets it.
- Dev server can serve stale workbench code: hard reload.
- ESLint `no-unmodified-loop-condition`: a const in a `while` condition fails. Put it in an `if` around the loop.
- The Generate tab colors nodes only from its color-by box. `main.tsx` `nodeStyle` reaches the Graph tab only.
