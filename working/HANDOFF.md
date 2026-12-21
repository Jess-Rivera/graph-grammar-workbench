# Handoff

Updated 2026-12-21, session 15. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only; never touch `packages/graph-grammar-native`.
- Jess writes populate logic and grammar rules. Explain with full rule names; never write their grammars or story designs. Jess keeps their own design notes.
- Design mode until Jess says settled. Read `populate.js`, the grammar and `populate info.xlsx` first. Never ask plumbing questions or what pass order already answers: state the obvious choice and move on.
- All story enforcement lives in `populate.js`; grammar only builds layout and picks the story.
- Give git commands only. No Co-Authored-By, no AI signature, no em-dashes.

## State

- Branch `grid-cycle`. Only this file is uncommitted.
- Every story is designed (Jess has details): LL brawnOrBrain, hub; LS hiddenShortcut, extremeDanger, lockKey, redHerringBoss, oneWayShortcut; SS openField, puzzleChase, simpleLockKey. None implemented. The xlsx simpleLockKey row is outdated.
- `minGap` is 5, which guarantees cells inside the A/B loop.

## Next

- Implement stories in the `populate.js` story pass (defaults, story, upgrades; story-placed rooms skipped later).
- Pinned until story work is done: Elite Four grammar (map 9, small fixed grid, Start at (0, 0), arena per quadrant; normal `gymMax` becomes 8).

## Traps

- Grid already links every neighbour pair (unlabelled). Spokes, field and locks relabel those links; `addLink` makes duplicates.
- `pathCells` and `arcOf` need `side`; `pathCells` is collected before the story pass.
- Rule checks: lines are ANDed; `or` with brackets on one line. `=` compares. Missing prop: comparisons fail, `!prop` is true.
- Populate syntax errors show no line. Ctrl+Z on Populate undoes the main grammar.
