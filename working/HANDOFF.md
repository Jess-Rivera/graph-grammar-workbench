# Handoff: graph-grammar-workbench fork

Updated 2026-12-13, end of session 6. Rewrite each session; keep under 5 KB.

## Working with Jess

- Jess's fork of the Kiberon editor, a sketch tool for PokeSurvivor #130 map rules. Nothing goes upstream or into PokeSurvivor. Never touch `packages/graph-grammar-native`.
- Build editor/engine features when asked. Jess is learning grammars: explain bugs, give single check lines against their props, never whole rules. Always use a rule's full current name (Jess renumbers).
- Plain operators over invented function names. Visual changes: Jess checks live (hot reload); run typecheck/tests, then hand off.

## Map model (decided this session)

- Hades-style rooms joined by warp doors, but players can walk back. Rooms can span several screens. The node graph is the right model.
- Not requirements: planarity, grid fit, 4 exits. Planarity is only a minimap-readability metric. A grid layout was built and parked in `git stash` ("parked: grid layout (gridEmbed) experiment").
- Real constraints, per room: door capacity by size (`degree(Room1) < Room1.maxDoors`), door wall sides (phase 2). Loops matter (backtracking) but keep them deliberate.

## Current grammar: cyclic-base

Live mirror `working/live.grammar.json` / `live.graph.json` (written by the dev server); saved copy `working/cyclic-base.grammar.json`.

- 1000 R0.0 rolls `pathLen`/`npathLen`; 999 R1.1/R1.2 grow Path/nPath; 998 R1.3 Gym.
- 900 R2.1a/b branches (`rootPos`, `pathORnpath`, `corridorAttempt`).
- 899 R2.2a/b corridor start (Entry step 1, Tip step 2, `corridorLen`, `entryPos`, `exitPos`); 898 R2.3 growth; 897 R2.4.2a cleanup (deletes Exit, Tip links to the route). Verified: each corridor has exactly `corridorLen` nodes.
- 896 R2.5 Branch Path Jump on; 895 R2.6/6b/6c jumps off (Jess finds jumps messy). Shortcut guards: Start and Pre-Gym in the LHS, kept in the RHS, `dist(Start1, a) + 1 + dist(b, PreGym1) >= dist(Start1, PreGym1)`.

Open issues told to Jess, not fixed yet:

- R2.5 still has a NAC, so it fires at most once (NACs are global).
- R2.2 Brick shares tier 899 with R2.2a/b and can brick a branch that had a partner.
- R2.4.2a draws its new link undirected; other corridor links are directed.

## Next: rules Jess plans (Jess builds them)

1. Route tags (`route: gauntlet` / `long`).
2. One-way shortcut back from near the Gym.
3. Vista link between routes, max 1 (planarity counts it; offer to ignore a label).
4. Dead ends with purpose (reward/rest), deeper first; a rest dead end could have a link Pokémon cannot follow.
5. Room size / `maxDoors`.

## Traps

- NACs are global: the engine blocks the rule if the pattern exists anywhere, not tied to LHS nodes. Use Checks (`dist(a, b) > 1`, flags).
- An LHS node missing from the RHS is deleted (an empty RHS deletes everything matched).
- In Checks a lone `=` compares. A missing prop fails a comparison, but `!prop` is true.
- Equal priority: rules drawn by weight; a rule without a done flag keeps the tier open.
- Path links measure the fewest steps; set "Through nodes labelled" when the shortest way goes round another route.
- A directed pattern link does not match an undirected host link.

## How to check things

- Run the engine on the mirror: scratch `.ts` importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, `node --experimental-strip-types --no-warnings`. `new Engine({...G, config: {...G.config, seed}})`, `e.run(undefined, r => r.ruleId)`. Sweep 1,000 seeds for firing counts, shortcuts, planarity (`packages/graph-grammar-react/src/planarity.ts` imports the same way).
- Never open the page in a fresh browser (it blanks the mirror).
- Tests: `npx vitest run` + `npx tsc --noEmit -p .` in `packages/graph-grammar` and `packages/graph-grammar-react`; tsc in `apps/web`. Run `npx eslint` on touched files before committing.
- `graphRenderer.ts` has 2 raw NUL bytes: edit it byte-safely. Several .tsx files are CRLF. Prettier single files only.

## Workbench features added this session

Graph view toolbar: **Start to Gym** route + steps, **planarity** true/false, **even spacing** (Force layout); click a node then Ctrl+click another for the route between them; node props sorted.

## Open

- Jess has not given feedback on even spacing, the route colours or the readout.
- Offered, not requested: anchored NACs, highlight the non-planar part, batch avg Start to Gym.
- Globals chip ignores text boxes (`textGlobals` ready). Phase 2 (danger, door sides, minimap) not started. `tools/map-graph.js` lacks expressions and rule text.
