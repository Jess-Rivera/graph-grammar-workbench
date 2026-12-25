# Handoff

Updated 2026-12-24, session 21. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only. Help size is in `CLAUDE.md`.
- Jess writes the `generate_*.js` scripts and `populate.js`. The Generate tab picks one (`generate_loop_first.js` is the old `generate.js`). Sessions 20-21 the AI coded after an agreed plan; one-offs.
- "Check" means read the saved file and `live.generated.json` first. Quote code, not line numbers.
- `docs/stories.txt` is Jess's notes. Git commands only. Design calls are his: options, no rulings.

## State

- Branch `grid-cycle`. Base loop as session 20 (box, heights, fence, halves, LL/LS/SS, walk A then B, redo 5).
- Step 11: `STORIES` roll after the walks, weight 1 each, sets `start.props.story`.
- Step 12, daughters: one roll per route room (`daughterChance` 0.4). Outside first, 1 inside per map. Good (`goodChance` 0.5) pairs nearest on the grid, same route and side, else rejoins its route; a fail trims to bad. Bad walks `badLen` 2. A rejoined fork rolls 1 child (`childChance` 0.3). No node may get a shorter way to Goal.
- Step 13: `findInside` again.
- `at()` reads `byCell`. Never change `gx`/`gy` by hand.
- Not run on the canvas yet. Sandbox, 40 seeds: about 4 rejoin and 8.5 dead ends a map, no shortcuts.

## Calls to confirm

`goodLenMin` 3; a pair is one fork; children get no children; A rolls before B; no cross forks.

## Next

1. Run seeds on the canvas; tune daughters and `ROUTE_KINDS`.
2. Webbing: a ring over 6 rooms rolls `webChance` to link two ring rooms that touch but are not linked. No new cell. Ask: split rings roll again? guard on route rooms or every node? even split or random pair?
3. Store the inside cells and the props populate needs.
4. `populate.js`: `arcOf` to `get(n, 'side')`.

## Open, ask Jess

- redHerringBoss: who places it. brawnOrBrain missing from stories.txt. `gymMax` 9 vs 12.

## Traps

- Do not set `position` in generate; `walkLoopNodes` does.
- Dev server can serve stale workbench code: hard reload.
- `prefer-const` turns a `let` back into `const` until a line reassigns it.
