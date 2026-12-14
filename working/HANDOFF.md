# Handoff: graph-grammar-workbench fork

Updated 2026-12-14, session 7. Rewrite each session; under 5 KB.

## Working with Jess

- Jess's fork of the Kiberon editor, a sketch tool for PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`.
- Build editor/engine features when asked. Jess is learning grammars: explain bugs, give single check lines, never whole rules. Use a rule's full current name (Jess renumbers).
- Plain operators over invented function names. Visual changes: Jess checks live (hot reload); run checks, then hand off.

## Map model

- Hades-style rooms joined by warp doors, players can walk back. Node graph is the model.
- Not required: planarity, grid fit, 4 exits. Planarity is only a minimap-readability metric. Grid layout parked in `git stash` (gridEmbed).
- Constraints: door capacity (`degree(Room1) < Room1.maxDoors`), door sides (phase 2). Loops are deliberate.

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

- **Route first layout** (Engine dropdown): Path top, nPath bottom. Loops are nested U shapes, interleaved ones split in/out; dead ends 4+ nodes outside (`LONG_MIN`). `crossings.ts` swaps: 2.84 to 0.53 crossings per map (300 seeds).
- **HSV + hex picker** (`ColorPicker.tsx`): legend, both node inspectors, rule colour. Per label (`labelColors`).
- **Rule folders**: `Grammar.folders` paths, `rule.group` = folder path, `folders.ts`; drag onto a folder; no folder reorder.
- **Compact rule header** (CSS only). **Snap to grid** (editor toolbar, `GRID` in `model.ts`, no visible grid yet).
- **Linked rules**: `Rule.link` number, `links.ts`, roman numeral chip in `RuleRow`, `LinkMenu.tsx` on the title bar.

## Multi-rule canvas: built, not yet seen by Jess on screen

- One SVG canvas (`RuleEditor.tsx`: pan, wheel zoom, Fit), laid out like the wireframe: one toolbar strip on top, and each open rule is objects on the canvas (`EditorCanvas.tsx` draws one rule as a group): `:: name` bar, params box (`RuleTitle` / `RuleParams`), panels, text boxes. Selection per rule; one floating inspector. `HEADER_H` 112 is a guess.
- State: `app.openRules`, `selectRule` (plain click, replaces), `openRule` / `closeRule` (Ctrl+click toggles), `focusRule`, `openLinked`. Card positions (`app.cardPos`) are in memory only.
- The `Linked` button opens the whole set; the rule list marks open rules.
- Not done: collapsible list, saved card layout, weighted RHS outcomes (only if links fall short).

## Next

- Offered: `chance(p)`, `a ? b : c`, `count("Label")`, `mod`; `if/else` in `on:` (props/globals only).
- Ask Jess: does testR Branch dies lack `!branch1.hadChild` on purpose?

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
