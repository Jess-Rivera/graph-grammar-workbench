# Handoff: graph-grammar-workbench fork

Updated 2026-12-20, session 12 (end). Rewrite each session; under 5 KB.

## Working with Jess

- Jess's own tool for sketching PokeSurvivor #130 map rules. Nothing goes upstream. Never touch `packages/graph-grammar-native`. The PokeSurvivor repo does not cite this repo.
- Jess is a beginner at JS: reads code, cannot yet write it. They write every table and the pass logic in `working/populate.js`. Teach in tiny steps: explain a concept, give a snippet with `___` blanks plus a hint per blank, have them run it and report. Do not write whole blocks or slip in defaults. Lay out options only when the choice is theirs. Explain every new JS word (`let`, scope, `??`). Do not state what they can already see. Build editor/engine code when asked, directly, no plan step, no coding agent.
- Give only git commands (no `cd`, no `npx`). The husky hook runs lint-staged (prettier, eslint); it does not run vitest or tsc. Push with `git push mine <branch>` (`master` tracks origin).
- Debug from `working/live.grammar.json`, `live.graph.json`, `live.populated.json` (gitignored). Commits: no Co-Authored-By, no AI signature. No em-dashes.

## Git state

- Branch `grid-cycle`. Uncommitted: `working/populate.js` (this session's work). Push state not checked. Not confirmed: vitest and tsc on the Populate work.

## populate.js now (Jess wrote the script part)

- Helpers added: `get(n, name)` reads id, label or any prop; `getAll(n, names)` returns a list. Also `pathCells` (nodes with a `side`), `arcOf(n)` ('A' if side == start routeASide, else 'B'), `story = get(start, 'story')`.
- Tables: `STORY_WEIGHTS[story][arc]` (role weights, all 1), `KIND_WEIGHTS[role]` (all 1, puzzle has 4 sub-groups), `rollDeep(table)` returns the names passed through.
- Loop over `pathCells`: every path cell starts `roomType 'encounter'`, `roleKind 'wildPokemon'`, `kindVariant null`. With `chance(UPGRADE_CHANCE)` (0.35) it rolls role then kind and overwrites the three props, sets `roomUpgraded = true`, counts `upgradedRooms`. After the loop it logs the count and `upgradedPercent`.
- Settled: base cells are not rooms and get no props. Start and goal get nothing (no `side`, so not in `pathCells`). `wildPokemon` is the default only, to be removed from `KIND_WEIGHTS` (check it is done). `encounter` stays in the role table, so a rolled encounter is a non-default one.
- Colour by prop takes one prop name, not an expression; colour by `roomUpgraded` or `roomType`.
- Seed result: 22 of 39 upgraded (56%) at 0.35. The code is correct; the seed is fixed so the same result repeats. Jess had not yet tested chance 0 and 1.

## Open

- Chance per cell vs exact count (shuffle and take N), and whether the share is per arc, per label (loop, detour, deadTip) or both.
- Stacking: can a cell hold a second role, and can a role repeat? Props are single values now (a second roll would overwrite). Options: one list of entries, or a second prop set.
- `variant` meaning, puzzle groups (Environmental interaction unplaced), Uber-Elite, tier and count by difficulty, story specials (key/lock, drop, openField).
- Layout: One Way direction; Red-Herring Boss meaning; block branches next to Start; scale `minGap` with size; RE1/RE2 miss the 2 `cycle` links that touch Start.
- `UPGRADE_CHANCE` sits inside the loop; reads better above it. The doc comment on `rollDeep` says `{ w, kinds }` but the code reads `.weights`.

## Traps

- Rule text: the checks box cannot assign; `=` there compares. Missing prop: comparisons fail, `!prop` is true. No ternary, no arrays in rule text.
- Populate: a syntax error shows no line (VS Code underlines it). Ctrl+Z on Populate undoes the main grammar. Add and remove nodes through the helpers so `node()` stays right. `console.log` of a missing prop shows `null`.
- Jess's VS Code user setting `editor.quickSuggestions.other` was `offWhenInlineCompletions`, which killed autocomplete; they were told to set it to `on`. No ghost text (Copilot not signed in, by choice).

## How to check

Simulate in Python, read the live files, or ask Jess. With Claude Code: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` in both packages. `graphRenderer.ts` has 2 NUL bytes (grep `-a`); several files are CRLF.
