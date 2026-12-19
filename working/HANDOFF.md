# Handoff: graph-grammar-workbench fork

Updated 2026-12-19, session 11 (end, Amazon Quick on the work machine). Rewrite each session; under 5 KB.

## Working with Jess

- Jess's own tool for sketching PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`. The PokeSurvivor repo does not cite this repo (decision 2026-12-19-130-drop-graph-grammar there).
- Jess types every grammar rule and every table in `working/populate.js`. Lay out options; Jess decides. Do not slip in defaults or rulings on design. Do not state what he can already see. Build editor/engine code when asked, directly, no plan step, no coding agent.
- Give only git commands (no `cd`, no `npx`). The husky hook runs lint-staged (prettier, eslint); it does not run vitest or tsc. Push with `git push mine <branch>` (`master` tracks origin).
- Debug from `working/live.grammar.json`, `live.graph.json` and `live.populated.json` (gitignored). Commits: no Co-Authored-By, no AI signature. No em-dashes.

## Git state

- Branch `grid-cycle`. Last commits: "Add a Populate tab..." and "Make the Populate canvas read-only...". Push state not checked.
- Not confirmed: vitest (`tests/populate.test.ts`) and tsc on the Populate work.
- Jess's tables in `working/populate.js` and `working/populate info.xlsx` go in the handoff commit.

## Built this session: the Populate tab

- Tab next to Rule editor. Each click asks "Import generated graph?"; Import copies the workbench graph and globals as the base.
- Run: GET `/__mirror/populate` reads `working/populate.js`, runs `populate({ graph, globals, rng })` on a fresh copy, writes `live.populated.json`. A throw or a broken graph puts the canvas back on the base. Reset only resets.
- Right pane (25%, resizable): Run, Reset, colour by prop; Inspector and Console tabs; story at the bottom. Console keeps history until Clear: run header with save time, errors at `populate.js:line:col`, logs, clickable nodes, run summary.
- Canvas is read-only (`readOnly` on GraphRenderer and GraphCanvas): select, pan, zoom, dim only.
- `rng` uses the grammar seed. `globals` keep their writable flags. `AppState(grammar, { persist: false })` keeps the copy out of autosave and settings.
- Code: `src/populate.ts`, `components/populate/`, `Workbench.tsx`, `GraphCanvas.tsx`, `graphRenderer.ts`, `ResizeHandle.tsx` (`reverse`), `state.ts`, `apps/web/vite.config.ts`, `apps/web/src/main.tsx`, `styles.css`.
- `populate.js`: one exported function, helpers on top (find, links, read, random, path, change), JSDoc + `@ts-check` for VS Code. Props are `n.props.x`. `removeNode` drops its links; `addNode` makes ids.

## Current grammar: grid-cycle

Unchanged from session 10: B1 grid (1000), PSG start/goal (953-950), CT cycle types (949), R1-R4 routes (948-945), 10 story rules (900), E0-E3 detours and dead ends (899-884), RE1/RE2 renames (100). Arc A is `side == start1.routeASide`.

## Next: obstacles in populate.js

Settled (Jess):

- Every node except Start and Goal starts as `encounter : wildPokemon`. Every path cell rolls the story's role table (keyed by story, then route A/B); the roll replaces the default.
- Then the role rolls its own kind table (not story-weighted). A kind entry is a number or `{ weights, kinds }` for a sub-table. A cell can stack roles.
- Boss kinds: Extreme Elite only (no Gym Leader, no Legendary). Placeholders are props; dots on nodes deferred.
- All weights 1 until the shape is done.

In the file now: `ROLE_WEIGHTS` (brawnOrBrain only), `KIND_WEIGHTS` (encounter, obstacle, puzzle with 4 placeholder groups), `rollDeep`. The pass loop is drafted in chat only: store `n.props.obstacles = [{ role, kind, variant }]`.

Open: off-route base cells; how a second role rolls and if a role can repeat; puzzle groups (Environmental interaction unplaced); Uber-Elite; tier and count by difficulty; story specials (key/lock, drop, openField) in a later pass.

Still open (layout): One Way direction; Red-Herring Boss meaning; block branches next to Start; scale `minGap` with size; RE1/RE2 miss the 2 `cycle` links that touch Start.

## Traps

- Rule text: the checks box cannot assign; `=` there compares and fails silently. Missing prop: comparisons fail, `!prop` is true. No ternary, no arrays (that is why Populate exists).
- Empty link label in a pattern matches any link; `*` keeps the label. NACs are global. Same-priority peers draw by weight; a failed pick drops out.
- Populate: a syntax error shows no line (VS Code underlines it). Ctrl+Z on Populate undoes the main grammar. Add and remove nodes through the helpers so `node()` stays right.

## How to check

Quick cannot run node: simulate in Python, read the live files, or ask Jess. With Claude Code: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` in both packages. `graphRenderer.ts` has 2 NUL bytes (grep `-a`); several files are CRLF.
