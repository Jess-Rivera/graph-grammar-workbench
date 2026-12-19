# Handoff: graph-grammar-workbench fork

Updated 2026-12-19, session 10 (end, Amazon Quick on the work machine). Rewrite each session; under 5 KB.

## Working with Jess

- Jess's own tool for sketching PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`. The PokeSurvivor repo no longer cites this repo (decision 2026-12-19-130-drop-graph-grammar there).
- Jess types every grammar rule. Give exact checks/changes text per rule, using the rule's current name. Lay out options; Jess decides. Build editor/engine code when asked, directly, no plan step, no coding agent.
- Give only git commands (no `cd`, no `npx`). The husky hook runs lint-staged (prettier, eslint); it does not run vitest or tsc. Push with `git push mine <branch>` (`master` tracks origin).
- Debug rules from `working/live.grammar.json` and `working/live.graph.json` (gitignored, written on each change). Commits: no Co-Authored-By, no AI signature. No em-dashes.

## Git state

- Branch `grid-cycle`, last commit "Grid layout: place nodes on every step so the map no longer flips at run end".
- NOT committed: the `sign()` and range `grid(xFrom, xTo, yFrom, yTo)` work in `expr.ts`, `script.ts`, `nodeProps.ts`, `ruleText.ts`, `tests/grid.test.ts`, `docs/.../rule-text.md`. Its `rewrite.ts` half went into the last commit, so HEAD does not type-check until these files are committed.
- New: `working/grid-cycle.grammar.json`, a saved copy of the live grammar (seed 12358).

## Built this session

- `grid(cols, rows, "Label")` and `grid(xFrom, xTo, yFrom, yTo, "Label")`: nodes with gx/gy, linked to cardinal neighbours, cap 10,000.
- `sign(x)` in checks and changes.
- Grid layout: dot grid, gy grows up, (0,0) framed, drag snaps and writes gx/gy, places nodes on every step (no 120 ms debounce, which flipped the map at the end of Play). `grid(...)` seeds y with gy up.
- Rule editor: Ctrl+click and Open Links place cards by their measured edges; a lone wide rule keeps its left edge in view.

## Current grammar: grid-cycle (by priority)

| Pri        | Rules                          | Job                                                                                          |
| ---------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| 1000       | B1                             | `progress` from loop (1-6) and gym (1-12); mapWidth/Height 7 to 23 plus jitter; centred grid |
| 953 to 950 | PSG1, PSG2a/b/c                | Start band 0.3-0.9, Goal 0.3-0.66, other quadrant, `minGap` 3; strict, loose, fallback       |
| 949        | CT1 LL, CT2 LS, CT4 SS (6/6/4) | Lengths and ratios (`aMin` etc.). In LS arc A is Long                                        |
| 948 to 945 | R1 to R4b                      | Direction-aware routes, walk one step closer to Goal on its `side`, bulges to targets        |
| 900        | 10 story rules                 | `start1.story`, `start1.forkHint`                                                            |
| 899 to 884 | E0, E1, E1b (889), E2, E3      | Budgets from `progress`; detours, deepen with turns, dead ends                               |
| 100        | RE1, RE2                       | Rename `cycle` links to Route A / Route B for reading                                        |

Arc A is `side == start1.routeASide`. Difficulty (1-5) is not used in the layout yet.

## Next: obstacles

Open choices: placeholders (role + tier, the Encounter AI fills them later) or concrete roles; label the cell or set a prop on the loop cell; where difficulty enters (counts, tier, hint odds). Game direction: between survivor and action RPG (Hades, Diablo, Qud), fights are a choice, run is timed. Roles drafted: encounter (tier), gate, hazard, puzzle, boss.

Still open: One Way direction; Red-Herring Boss meaning; block branches next to Start; scale `minGap` with size; link colours by label (offered); plain grid links as walls in the tile step. E1b at 889 deepens after all detours open (891 deepens each first).

## Traps

- The checks box cannot assign; `=` there compares and fails silently. Missing prop: comparisons fail, `!prop` is true.
- Empty link label in a pattern matches any link; `*` node label matches any and keeps the label in the RHS. The grid links all neighbours, so only `cycle` marks a route step.
- `randInt` swaps reversed ends; returns null in checks. Globals written in `on:` apply at once. NACs are global. Same-priority peers draw by weight; a failed pick drops out.

## How to check

Quick cannot run node: simulate rules in Python, read the live files, or ask Jess. With Claude Code: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` in both packages. `graphRenderer.ts` has 2 NUL bytes (grep `-a`); several files are CRLF.
