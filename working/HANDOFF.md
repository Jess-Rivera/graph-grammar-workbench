# Handoff: graph-grammar-workbench fork

Updated 2026-12-14, end of session 7. Rewrite each session; under 5 KB.

## Working with Jess

- Jess's fork of the Kiberon editor, a sketch tool for PokeSurvivor #130 map rules. Nothing goes upstream or into PokeSurvivor. Never touch `packages/graph-grammar-native`.
- Build editor/engine features when asked. Jess is learning grammars: explain bugs, give single check lines, never whole rules. Use a rule's full current name (Jess renumbers).
- Plain operators over invented function names. Visual changes: Jess checks live (hot reload); run checks, then hand off.

## Map model

- Hades-style rooms joined by warp doors, players can walk back. Node graph is the model.
- Not required: planarity, grid fit, 4 exits. Planarity is only a minimap-readability metric. Grid layout parked in `git stash` (gridEmbed).
- Real constraints: door capacity by size (`degree(Room1) < Room1.maxDoors`), door wall sides (phase 2). Loops are deliberate.

## Current grammar: cyclic-base

Live mirror `working/live.*.json` (written by the dev server, one way); saved copy `working/cyclic-base.grammar.json`.

- 1000 R0.0 rolls `pathLen`/`npathLen`; 999 R1.1/R1.2 grow Path/nPath; 998 R1.3 Gym.
- 900 R2.1a/b branches (`rootPos`, `pathORnpath`, `corridorAttempt`).
- 899 R2.2a/b corridor start (`corridorLen`, `entryPos`, `exitPos`); 898 R2.3 growth; 897 R2.4.2a cleanup.
- 896 R2.5 Branch Path Jump on; 895 R2.6/6b/6c jumps off. Shortcut guards: Start and Pre-Gym in the LHS, kept in the RHS, `dist(Start1, a) + 1 + dist(b, PreGym1) >= dist(Start1, PreGym1)`.

Open issues (told to Jess):

- R2.5 still has a NAC, so it fires at most once (NACs are global).
- R2.2 Brick shares tier 899 with R2.2a/b and can brick a branch that had a partner.
- R2.4.2a draws its new link undirected; other corridor links are directed.

## Next: rules Jess plans (Jess builds them)

1. Route tags (`route: gauntlet` / `long`).
2. One-way shortcut back from near the Gym.
3. Vista link between routes, max 1 (Jess does not remember it; unconfirmed).
4. Dead ends with purpose (reward/rest), deeper first.
5. Room size / `maxDoors`.

## Session 7: built, not yet seen by Jess on screen

- **Route first layout** (Engine dropdown): Path top, nPath bottom, Start left, Gym right. Loops (a chain leaving and rejoining one route) are nested U shapes; interleaved loops split inside/outside; dead ends: 4+ nodes outside (`LONG_MIN`), fewer inside. Swaps cut crossings (`crossings.ts`): 2.84 to 0.53 per map over 300 seeds. Odd cycles of interleaved loops still cross.
- **HSV + hex colour picker** (`ColorPicker.tsx`): legend swatch, graph node inspector, rule editor node inspector, rule colour. Node colour is per label (`labelColors`), not per node.
- **Rule folders**: `Grammar.folders` (paths), `rule.group` = folder path, `folders.ts`, panel buttons, drag rule/folder onto a folder, "Ungrouped" drop area. Folder drag-reorder was dropped.
- **Compact rule header** (CSS only).

## Jess's plan, not built

- **Multi-rule infinite canvas** (wireframe: `Downloads/graph-grammar-workbench-idea.excalidraw`). Editor shows one rule today (`selectRule`; `EditorCanvas.tsx` 1,122 lines).
- **Linked rules**: `Rule.link?: number`, shown as roman numerals `I`, `II` in the rule list; a `Linked` button on the title bar opens the whole set. Group, not pair. Ctrl+click opens several rules.
- **Snap to grid** toggle for LHS/RHS.
- Weighted RHS outcomes (wireframe frames 2, 3): only if links are not enough.
- Offered: `chance(p)`, `a ? b : c`, `count("Label")`, `mod`; `if/else` in `on:` (props/globals only).
- Ask: does testR Branch dies lack `!branch1.hadChild` on purpose?

## Traps

- NACs are global: the engine blocks the rule if the pattern exists anywhere, not tied to LHS nodes. Use Checks (`dist(a, b) > 1`, flags).
- An LHS node missing from the RHS is deleted (an empty RHS deletes everything matched).
- In Checks a lone `=` compares. A missing prop fails a comparison, but `!prop` is true.
- Equal priority: drawn by weight; a rule without a done flag keeps the tier open.
- Path links measure fewest steps; use "Through nodes labelled" when the shortest way goes round another route.
- A directed pattern link does not match an undirected host link.

## How to check things

- Run the engine: scratch `.ts` importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, `node --experimental-transform-types --no-warnings` (layout files need transform). `new Engine({...G, config: {...G.config, seed}})`, `e.run(undefined, r => r.ruleId)`. Sweep seeds for firing counts, planarity, layouts.
- Never open the page in a fresh browser (blanks the mirror).
- Before committing: `npx vitest run`, `npx tsc --noEmit -p .` and `npx eslint` in both packages; tsc in `apps/web`.
- `graphRenderer.ts` has 2 raw NUL bytes: edit it byte-safely. Several .tsx files are CRLF. Prettier single files only.

## Open

- No feedback yet on even spacing, route colours, the readout, or any session 7 UI.
- Globals chip ignores text boxes (`textGlobals` ready). Phase 2 (danger, door sides, minimap) not started.
