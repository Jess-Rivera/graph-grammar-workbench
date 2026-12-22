# Handoff

Updated 2026-12-22, session 16. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only.
- Jess writes `populate.js`; never edit it without a clear yes. They read code well but are rusty at writing: show a similar example, they write, you check. Keep their pseudocode in their own style.
- Never write their grammars or story designs. Use full rule names. Skip plumbing questions.
- Give git commands only. No AI signature, no em-dashes.

## State

- Branch `grid-cycle`. `populate.js` and this file are uncommitted. The commit hook reformats files: save before committing.
- `populate.js`: settings above `populate()`; inside it helpers, populate functions (one task each), actions.
- Actions: defaults loop, (story gap), upgrade loop. No story implemented.
- `walkLoopNodes(arc)` in progress, body was unsaved at handoff. It stamps `position` on loop nodes from Start (0). Last fix: both `.find`s need `n.label === 'loop'`.

## Next

1. Finish `walkLoopNodes`, call it for 'A' and 'B' before the story gap, check numbers in the Inspector.
2. Skip `storyPlaced` rooms in the upgrade loop (not in `upgradeRoom`).
3. Stories, from `docs/stories.txt`.

## Open, ask Jess

- lockKey: a detour joining B nodes 1 and 2 bypasses the lock (28 of 200 LS maps). Suggested: lock that detour link too.
- hub: spokes missed one route on 1 of 200 LL maps. Suggested: closest cell reaching both.
- redHerringBoss: stories.txt says map rules place it; the grammar does not.
- brawnOrBrain is missing from stories.txt. Hub `roomType` is unnamed.

## Traps

- All grid neighbours are linked; walkable links have a label. `path()` ignores labels.
- Start's links stay `cycle`, not `routeA`/`routeB`.
- Relabel links; `addLink` makes duplicates.
- Pinned: Elite Four grammar.
