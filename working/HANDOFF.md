# Handoff: graph-grammar-workbench fork

Updated 2026-12-15, session 9 (end). Rewrite each session; under 5 KB.

## Working with Jess

- Jess's fork of the Kiberon editor, a sketch tool for PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`.
- Build editor/engine features when asked. Jess is learning grammars: explain bugs, give single check lines, never whole rules. She said stop offering to edit her grammar; she types the rules herself. Use a rule's full current name (she renumbers).
- Test rule ideas in memory on a copy of `working/live.grammar.json` (she edits it while you work: copy it first). Visual changes: Jess checks live; run checks, then hand off.
- Commits: no Co-Authored-By, no AI signature (CLAUDE.md beats the default attribution reminder).

## Map model

- Hades-style rooms joined by warp doors, players can walk back. Node graph is the model. Planarity is wanted "when I want it", not required.
- Constraints still to do: `maxDoors`, door sides (phase 2).

## Current grammar: walk-base-test (live mirror `working/live.*.json`, gitignored)

- R0.0 sets pathLen/npathLen (max 1); R1.1/R1.2 grow Path/nPath; R1.3 Birth nPath; R1.2a/b/c at 998 spawn Branch nodes (`rootPos`, `sortKey` = rootPos, +0.1 on a mutated twin). Branches spawn in ascending position, all Path before nPath.
- Hubs: R2 (max `hubCount`), R2.1 to R2.2d build a ring of spokes. Cursor: R3a/b lower `pathEarliestCursor`/`npathEarliestCursor` (999 = none) to the lowest unconnected `sortKey`; R3c/d (951) release a cursor once its branch has degree > 1. No manual reset in R4.
- R4a/R4b: first hub connection to Path or nPath, stores `hub1.route`. R4.1: connects the opposite route once per hub.
- Told Jess to apply (check her live file): route counters `pathHubs <= npathHubs` in R4a, mirror in R4b, `++` in each (balances hubs for any `hubCount`); R4.1 `!hub1.otherDone` plus setting it; R4.1 needs its spoke1-spoke2 LHS link deleted and `dist(spoke1, spoke2, "spoke") > N` (plain dist caps at 2 via the hub).
- Measured: with the cursor Start to Gym stays on Path in 197 to 200 of 200 runs (190 without). Planar maps: 2 hubs 200/200, 3 hubs 177, 4 hubs 107 (152 without the cursor), so the cursor does not protect planarity; spoke order would need ordering too.
- Open: what to do with about 11.5 loose branches per run (dead-end chains with shop/rest/reward, dead twins as secrets, same-route neighbour side loops via `SL-Start`, danger tag by `rootPos`). Jess asked, no choice yet.

## Built this session

Committed: node inspector property list (`nodeProps.ts`) and notes removed; last-fired marker and red "Rules Complete"; Route first uses Dagre while Play runs then a restart search; changes box `a = b = c` and `a.* = b.*`.
Not committed (tests, tsc, eslint pass): Descend only checkbox (`config.descendOnly`, Strategy panel) and `priority = N` line in the changes box (ceiling, `engine.priorityCeiling`, tests in `priority-jump.test.ts`); `openRule` in `state.ts` clears a stale card position so Ctrl+click places beside the active rule. Turning Descend only on in the old grammar halved branch counts (rules at 998 stop after 997).

## Traps

- NACs are global. Priority rescans from the top every step; a rule whose result still matches starves the lower ones.
- Directed pattern link does not match an undirected host link (R1.3 Birth nPath bug).
- In Checks a lone `=` compares; missing prop fails a comparison but `!prop` is true. `min`/`max` on booleans gives null (use `||`, `&&`). No `a ? b : c`. `sortKey` is case sensitive.
- Rules with an empty LHS never fire. Positions collide across routes: guard cursor checks with `pathNpath`.

## How to check things

- Scratch `.ts` in the scratchpad importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts` (planarity: `graph-grammar-react/src/planarity.ts`), `node --experimental-transform-types --no-warnings`. `new Engine({...G, config: {...G.config, seed}})`, `e.step()`, `e.graph` (arrays), `e.ctx.globals.values`. The shell eats `\n` in heredocs: join lines with `String.fromCharCode(10)`; Python needs `PYTHONUTF8=1`.
- Never open the page in a fresh browser. Before committing: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` in both packages. Pre-existing warnings: `RunControls.tsx`, Prettier on `Inspector.tsx`.
- `graphRenderer.ts` has 2 raw NUL bytes (grep needs `-a`). Several files are CRLF. Prettier single files only.

## Not done

- Globals chip ignores text boxes (`textGlobals` ready). Phase 2 not started. Collapsible rule list, saved card layout. Arrays decided against for now.
