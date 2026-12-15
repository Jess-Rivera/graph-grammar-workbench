# Handoff: graph-grammar-workbench fork

Updated 2026-12-14, session 8 (end). Rewrite each session; under 5 KB.

## Working with Jess

- Jess's fork of the Kiberon editor, a sketch tool for PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`.
- Build editor/engine features when asked. Jess is learning grammars: explain bugs, give single check lines, never whole rules. Use a rule's full current name (Jess renumbers).
- Plain operators over invented function names. Visual changes: Jess checks live (hot reload); run checks, then hand off.
- Commits: no Co-Authored-By, no AI signature (CLAUDE.md beats the default attribution reminder).

## Map model

- Hades-style rooms joined by warp doors, players can walk back. Node graph is the model.
- Not required: planarity, grid fit, 4 exits. Grid layout parked in `git stash` (gridEmbed). Loops are deliberate.
- Constraints still to do: `maxDoors` (`degree(Room1) < Room1.maxDoors`), door sides (phase 2).

## Current grammar: cyclic-base (live mirror `working/live.*.json`, one way)

Jess's new approach: everything starts as a branch, then connection rules compose loops. Corridor/jump rules (R2.2 to R2.6c) are OFF; ignore them.

- 1000 R0.0 globals; 999 R1.1/R1.2 grow Path/nPath; 998 R1.3 Gym; 900 R2.1a/b spawn a branch (`branchPos`=1, `rootPos`, `pathORnpath`).
- 899 R2.G1 Grow Branch / R2.G2 Branch dies (50/50), R2.M1 Mutated Child (w 1) / R2.M2 Dead Child (w 5). Both G rules need `!branch1.hadChild`.
- 800 R3.1 Small Loop (`branchPos` 2 pairs, `dist > 1`, max 2), R3.2 Large Loop (tips at `branchPos > 3`, root gap 1 or 2, max 2).

Measured (200 to 300 seeds, in memory, grammar untouched):

- G1/G2 50/50 gives about 2 rooms per branch; `<= branchMaxLength` (4) really caps at 5. Jess may want `<` in R2.G1.
- R3.2 fired in about 15% of runs at root gap 1 and both `> 3`; loosening to gap `< 3` raised it (0.26 per run). `> 2` would give about 40%.
- R3.1's NAC capped it at 1 per run (NACs are global); Jess replaced it with `dist(branch1, branch2) > 1`.

## Open with Jess

- "Double loops": Jess wants to avoid them. Asked whether that means the same pair linked twice (the `dist` check covers it) or overlapping/adjacent small loops (needs a `looped` flag set in the script plus `!branch1.looped` checks). Unanswered.
- Connected tips have degree 2 but `hadChild` false, so `!hadChild` is the tip test once loops exist. `degree == 1` only means "no loop yet" (R3.2 uses it on purpose).
- Ideas offered, none built: tip to tip across routes, tip back to path behind root, one-way shortcut near the Gym, deepest tip to Reward, short stubs to rest/shop, mutated sibling as secret, hubs (`maxDoors`), danger by depth, vista link max 1. Offered: `chance(p)`, `a ? b : c`, `count("Label")`, `mod`, `if/else` in `on:`.

## Built this session (committed)

- Panel right-click: "Add * node here". Dragging LHS to empty RHS copies the node's label (RHS to LHS and same-panel drops still use the brush).
- Link numbers pack (`tidyLinks` in `links.ts`, called from link/unlink/`removeRule`): deleting Link I turns II into I. Saved grammars with gaps are only tidied on the next link change.
- Multi-rule canvas, route first layout, HSV picker, rule folders, snap to grid, linked rules: Jess says the canvas looks great.

## Traps

- NACs are global: the engine blocks the rule if the pattern exists anywhere. Use Checks (`dist`, flags, `degree`).
- A tier draws a rule by weight, then a random match of it. A rule that matches more nodes than its partner (old R2.G2) skews odds.
- An LHS node missing from the RHS is deleted, and so is its subtree's link to the rest (cause of floating nodes).
- In Checks a lone `=` compares; `0 < a < 2` works. A missing prop fails a comparison, but `!prop` is true.
- Equal priority: drawn by weight; a rule without a done flag keeps the tier open.
- A directed pattern link does not match an undirected host link.
- Jess edits the live grammar while you test (rules get toggled). Re-read it before every sim.

## How to check things

- Scratch `.ts` importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, `node --experimental-transform-types --no-warnings`. `new Engine({...G, config: {...G.config, seed}})`, `e.run(undefined, r => ...)`, graph in `e.graph`. Force rules on/off in memory only.
- Never open the page in a fresh browser (blanks the mirror).
- Before committing: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` in both packages; tsc in `apps/web`. Pre-existing lint warning in `RunControls.tsx`.
- `graphRenderer.ts` has 2 raw NUL bytes: edit it byte-safely. Several .tsx files are CRLF. Prettier single files only.

## Not done

- Globals chip ignores text boxes (`textGlobals` ready). Phase 2 (danger, door sides, minimap) not started. Collapsible rule list, saved card layout.
- Ask Jess: untracked `working/cyclic-base.before-rule-text.grammar.json` (keep or delete?).
