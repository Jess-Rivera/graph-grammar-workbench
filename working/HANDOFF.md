# Handoff

Updated 2026-12-22, session 17. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only.
- Jess writes `populate.js`; never edit it without a clear yes. One small step at a time: plain words first, a line or two of syntax if stuck, not a near-copy of the answer.
- `docs/stories.txt` is Jess's own notes, not a spec. Don't police it.
- Never write their grammars or story designs. Use full rule names.
- Give git commands only. No AI signature, no em-dashes.

## State

- Branch `grid-cycle`. `populate.js` and this file are uncommitted. The commit hook reformats files: save before committing.
- File order: constants, functions, actions. Story functions are `const` arrows, with `SET_STORY` below them.
- Working: defaults, `walkLoopNodes` A and B, story lookup (`SET_STORY[story]`), upgrades that skip `storyPlaced`.
- `extremeDanger` places its elite on B node 2.

## Next

1. `KIND_OVERRIDES` is saved as a full table but nothing reads it. Last discussed: make it multipliers (suggested name `KIND_MULTIPLIERS`), only `elitePokemon: 3` for extremeDanger B encounter.
2. A function that returns a NEW table: every name in either table, normal x multiplier, missing on either side = 1 (so story-only kinds work). Use it in `upgradeRoom`. Puzzle groups are nested `{ weights, kinds }`: handle them.
3. Next story, Jess picks.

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
