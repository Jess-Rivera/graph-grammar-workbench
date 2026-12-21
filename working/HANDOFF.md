# Handoff: graph-grammar-workbench fork

Updated 2026-12-21, session 13 (end). Rewrite each session; keep it short (under 4 KB). Longer design lives in `working/docs/prevSessionDesignNotes.md`.

## Working with Jess

- Jess's own tool for sketching PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`.
- Jess is a beginner at JS: reads code, cannot yet write it. They write the tables and pass logic in `working/populate.js`. Teach in tiny steps: explain, give a snippet with `___` blanks plus a hint per blank, they run it and report. No whole blocks, no slipped-in defaults. Explain every new JS word. Jess can override per request ("just give me the fixes"). Build editor/engine code when asked, directly, no plan step.
- **Design first, code later.** When a topic is open, settle its scope with Jess before showing any code. This session I jumped to a snippet early and was corrected.
- Give only git commands (no `cd`, no `npx`). Husky runs lint-staged (prettier, eslint), not vitest or tsc. Push with `git push mine <branch>`.
- Debug from `working/live.grammar.json`, `live.graph.json`, `live.populated.json` (gitignored). Commits: no Co-Authored-By, no AI signature. No em-dashes.

## Git state

- Branch `grid-cycle`. Uncommitted: `working/populate.js` (type fixes), `ResizeHandle.tsx`, `PopulateView.tsx`, `styles.css` (Populate pane split), new `working/docs/`. Nothing committed or pushed this session.
- Checked: tsc and eslint clean on the react package and on `populate.js`. Not run: vitest. Prettier warns on CRLF working copies only (pre-existing).

## Done this session

- `populate.js` is clean under `// @ts-check`: `Record<string, any>` on the two weight tables, `Node` type on `arcOf`, a start/goal guard, and `get` now reads `id`/`label` directly and everything else from `props`.
- Populate right pane: Inspector over Console in a draggable top/bottom split (`ResizeHandle` has a `horizontal` option), each half scrolls, visible grey grip. Split height resets on reload.
- Jess ran the upgrade pass on several seeds and says the rolls look fine.

## Design in progress

- Object placement pass (non-terminal symbols: key, lock, chest and so on). Fully written up in `working/docs/prevSessionDesignNotes.md`. Nothing built.
- Next topic, chosen by Jess: **story props.** Before objects, enforce each story on the map in `populate.js`. Brawn or Brain is done (it is only a roomType weighting). The story rules in the grammar only set `start.story` (and `forkHint`), so all enforcement is in populate. Route shapes: Long-Long (brawnOrBrain, hub), Long-Short (hiddenShortcut, extremeDanger, lockKey, redHerringBoss, oneWayShortcut), Short-Short (openField, puzzleChase, simpleLockKey). Start has `routeALong`, `routeBLong`, `routeASide`.
- Proposed first story: extremeDanger (the live graph is one). I asked Jess which arc is dangerous, what danger changes in the rooms, and lean versus guarantee. Waiting on their answer.

## Other open items

- Upgrade pass: chance per cell vs exact count, share per arc or per label, stacking, `variant` meaning, puzzle groups, tier by difficulty. `UPGRADE_CHANCE` sits inside the loop; the `rollDeep` doc comment mentions `{ w, kinds }` but the code reads `.weights`. Check `wildPokemon` is removed from `KIND_WEIGHTS`.
- Layout: One Way direction, Red-Herring Boss meaning, block branches next to Start, scale `minGap`, RE1/RE2 miss the 2 `cycle` links touching Start.

## Traps

- Rule text: the checks box cannot assign; `=` compares. Missing prop: comparisons fail, `!prop` is true. No ternary, no arrays.
- Populate: a syntax error shows no line (VS Code underlines it). Ctrl+Z on Populate undoes the main grammar. Add and remove nodes through the helpers. `console.log` of a missing prop shows `null`. Colour by prop takes one prop name.
- `graphRenderer.ts` has 2 NUL bytes (grep `-a`); several files are CRLF.
