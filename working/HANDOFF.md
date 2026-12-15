# Handoff: graph-grammar-workbench fork

Updated 2026-12-15, session 9 (end). Rewrite each session; under 5 KB.

## Working with Jess

- Jess's fork of the Kiberon editor, a sketch tool for PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`.
- Build editor/engine features when asked. Jess is learning grammars: explain bugs, give single check lines, never whole rules. Use a rule's full current name (Jess renumbers).
- Plain operators over invented function names. Visual changes: Jess checks live (hot reload); run checks, then hand off.
- Commits: no Co-Authored-By, no AI signature (CLAUDE.md beats the default attribution reminder).

## Map model

- Hades-style rooms joined by warp doors, players can walk back. Node graph is the model.
- Not required: planarity, grid fit, 4 exits. Grid layout parked in `git stash` (gridEmbed). Loops are deliberate.
- Constraints still to do: `maxDoors` (`degree(Room1) < Room1.maxDoors`), door sides (phase 2).

## Current grammar: walk-base-test (live mirror `working/live.*.json`, one way, gitignored)

- Not saved as a file under `working/`; Jess works in the live workspace. Older ones: cyclic-base, spine-base.
- 1000 R0.0 Set Path Globals (max 1) sets pathLen/npathLen; 999 R1.1 Grow Path (cap `pathLen`); 997 R1.3 Birth nPath (max 1); 996 R1.2 Grow nPath (cap `npathLen`); 998 R1.2a/b/c Path children.
- Fixed this session: R0.0 re-matched forever and starved R1.1 (cap it with max 1 or `!Path2.pathPos`); R1.3 made undirected links so R1.2's directed link never matched.
- Jess's next idea: pair two same-route tips (`0 < abs(branch2.rootPos - branch1.rootPos) < 5`, same `pathORnpath`, both `!hadChild`) and spawn an `SL-Start` node linked to both. Guard re-firing with a flag (`!branch1.slDone`); NACs are global.
- Open from before: "double loops" (same pair twice vs adjacent loops; a `looped` flag fits the second).

## Built this session (committed)

- Node inspector: notes under the colour picker removed; "Properties across all rules" list under Delete node (`nodeProps.ts`, by label; follows `a.* = b.*`; redraws on 'rules'/'graph').
- Changes box: `a = b = c` expands to `b = c` then `a = b` (one value, so `randInt` rolls once); `a.* = b.*` copies every prop (kind `copy` in `script.ts`, run in `rewrite.ts`). Not chainable.
- Rule list: `app.lastStep` marks the rule a Step picked ("just fired", amber "skipped" for a probability skip); at the fixpoint the last rule that fired shows red "Rules Complete". Run to end / Burst / Turbo clear it (engine does not report the last rule there).
- Route first layout: Dagre while Play runs (`setGenerating`), full crossing search when it stops (restarts, 0.7 s cap, seeded).
- Jess decided against arrays for now; separate props or flags instead. Revisit if she needs `has(list, x)`.

## Traps

- NACs are global: the engine blocks the rule if the pattern exists anywhere. Use Checks (`dist`, flags, `degree`).
- Priority runs the highest rule that matches; a rule whose result still matches (no flag, no cap) starves everything below it.
- A tier draws a rule by weight, then a random match of it.
- An LHS node missing from the RHS is deleted, and so is its subtree's link to the rest.
- In Checks a lone `=` compares; `0 < a < 2` works. A missing prop fails a comparison, but `!prop` is true. In `on:` the part after the first `=` is an expression.
- A directed pattern link does not match an undirected host link.
- Jess edits the live grammar while you test. Re-read it before every sim.

## How to check things

- Scratch `.ts` in the scratchpad importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, `node --experimental-transform-types --no-warnings`. `new Engine({...G, config: {...G.config, seed}})`, `e.step()`, graph in `e.graph` (arrays). Force rules in memory only.
- Never open the page in a fresh browser (blanks the mirror).
- Before committing: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` in both packages. Pre-existing lint warning in `RunControls.tsx`; Prettier flags `Inspector.tsx` already.
- `graphRenderer.ts` has 2 raw NUL bytes (grep needs `-a`): edit byte-safely. Several files are CRLF. Python on Windows needs `PYTHONUTF8=1`. Prettier single files only.

## Not done

- Globals chip ignores text boxes (`textGlobals` ready). Phase 2 (danger, door sides, minimap) not started. Collapsible rule list, saved card layout.
