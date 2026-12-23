# Handoff

Updated 2026-12-22, session 18. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only.
- Jess writes `populate.js`; never edit it without a clear yes. Give numbered steps, the odd syntax, and a similar example. Not the full answer, not one tiny step.
- "Check" means read the saved file and `live.populated.json` first.
- `docs/stories.txt` is Jess's notes, not a spec. Never write their grammars or story designs.
- Give git commands only. No AI signature, no em-dashes.

## State

- Branch `grid-cycle`. Uncommitted: `populate.js`, this file, `graphRenderer.ts` (gym route band under links), `GraphEdgeInspector.tsx` (Populate tab shows link props).
- `buildKindTable` applies `KIND_MULT` in `upgradeRoom`.
- Stories done: extremeDanger, oneWayShortcut, simpleLockKey.
- Done until the objects pass: hiddenShortcut (door only), lockKey (Start and Goal doors of B locked, key on A, payday mid-B).

## Next

1. `KIND_MULT` elitePokemon is still at the test value 1000; back to 3.
2. puzzleChase (suggested), then hub or openField.

## Later

- Objects pass: skip rooms with `hasKey`, or a second key overwrites the story key's `lockID`.
- lockKey payday contents undecided. Hidden door's required item is for later.
- Weights stay placeholders until more stories are in.

## Open, ask Jess

- hub: spokes missed one route on 1 of 200 LL maps. Suggested: closest cell reaching both. Hub `roomType` is unnamed.
- redHerringBoss: stories.txt says map rules place it; the grammar does not.
- brawnOrBrain is missing from stories.txt.

## Traps

- `path()` and `dist()` ignore link labels and cut between touching rooms. Last B position = count of B loop rooms.
- Side -1 is not always A; use `arcOf`.
- Only loop rooms (and Start) have `position`.
- Relabel links; `addLink` makes duplicates.
- Pinned: Elite Four grammar.
