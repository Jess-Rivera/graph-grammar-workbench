# Handoff: graph-grammar-workbench fork

Updated 2026-12-21, session 14 (end). Rewrite each session; keep it short (under 4 KB). Longer design lives in `working/docs/`.

## Working with Jess

- Jess's own tool for sketching PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`.
- Jess is a beginner at JS and grammars. They write populate logic and grammar rules themselves: explain fixes with full rule names and example expressions, never write their grammars. Build editor/engine code directly when asked.
- Design mode: no code until Jess says a design is settled. Read `populate.js` and the grammar before asking; never ask what the code or grammar already answers (Jess was frustrated by obvious questions this session). Do not write story designs into docs: Jess keeps their own notes.
- All story enforcement lives in `populate.js`. The map editor only builds the base layout and picks the story.
- Give only git commands. Commits: no Co-Authored-By, no AI signature. No em-dashes.

## Git state

- Branch `grid-cycle`. Everything from this session is uncommitted (react package, `apps/video` one line, `pnpm-lock.yaml`). Checked: tsc clean, 102 react tests pass, eslint clean except the old `RunControls.tsx` warning.

## Built this session (editor)

- Labels match case-insensitively for the Start to Gym readout (`routes.ts nodesLabelled`).
- Start to Gym and "Selected n" walk labelled links only, never `base` nodes (`MAP_ROUTES`, `startToGym` in `routes.ts`). Selected n chains Ctrl+click stops in order.
- Grid is the only layout: force, dagre, elk, route removed with their UI, settings, deps. `apps/video` no longer sets a layout (its force baking will look wrong; Jess does not use it).
- Batch summary has a Start to Gym avg/min/max row; runs with no route are excluded and counted.

## Story props (populate), settled with Jess

- Pass order: defaults, then story enforcement (sets a story-placed marker), then upgrades. Later passes and `pathCells` skip marked rooms. Story pass may overwrite defaults.
- Kind boosts go in a new `KIND_OVERRIDES` (story, arc, role, full replacement table), falling back to `KIND_WEIGHTS`.
- Settled: extremeDanger, hiddenShortcut (Devon Scope, Big Chest/Key on B), redHerringBoss, lockKey (one key, two locks, group id), oneWayShortcut. Jess holds details. Nothing implemented.
- Object notes: "pair id" is now "group id"; story-mandated objects (Step 0) are placed first in the objects pass and do not use the extra-group roll. Dead groups across one-way links are fine. `working/docs/prevSessionDesignNotes.md` not yet updated for this.
- Open: hub (LL). Jess wanted a `hub` node inside the A/B loop; paused while fixing corridor maps. Then Short-Short: openField, puzzleChase, simpleLockKey.

## Grammar work Jess did (verify next session)

- `debugMap` global ("random", "LL", "LL:hub") gates cycle-type and story rules.
- Start placement retries: writable `startMaxBand` (0.9) and `startSet`; `PSG2c Goal Placement fallback` resets Start and lowers the band. Both PSG1 and PSG2c need max applications 0. Reset leaves `cycleSet` on the old base node.
- Gym placed right after Goal (priority 950) on Goal's far side; check must be one line with `or`.
- `minGap` 4. Corridor-width check in `R2 Walk` offered, not done.

## Next

- Elite Four: its own grammar. Map 9 of each loop, fixed small grid, Start at (0, 0), one arena per quadrant, few rooms, web-like links. Exit is game code. Normal grammar `gymMax` becomes 8 (adjust `progress` sizing). Legendary hub and arena are game rooms, not grammar.
- Batch on big maps (Loop 6, Gym 12) is slow; Jess is fine with it. Chunked batch or profiling offered.

## Traps

- Rule checks: every line is ANDed; use `or` with brackets on one line. `=` compares. Missing prop: comparisons fail, `!prop` is true.
- Populate: syntax error shows no line. Ctrl+Z on Populate undoes the main grammar. `console.log` of a missing prop shows `null`.
- `graphRenderer.ts` has 2 NUL bytes; several files are CRLF.
