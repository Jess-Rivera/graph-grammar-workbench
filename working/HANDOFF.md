# Handoff

Updated 2026-12-23, session 19. Keep under 2 KB. Rewrite each session.

## Working with Jess

- PokeSurvivor #130 map tool. Fork only. Help size is in `CLAUDE.md`.
- Jess writes `generate.js` and `populate.js`. "Check" means read the saved file and `live.generated.json` or `live.populated.json` first.
- Read the file before naming code in it. One small piece at a time.
- `docs/stories.txt` is Jess's notes. Git commands only.

## State

- Branch `grid-cycle`. puzzleChase is done.
- New Generate tab runs `working/generate.js` from an empty graph. Populate can import its map.
- Generation is moving from grammar rules to JS. The rules stay as they are (`grid-cycle.grammar.json` matches live).
- No base cells or empty links: only real rooms and doors.
- Done: `progress`, `distance` (14 to 30 steps), Start at (0,0), Goal, Gym on a random side of Goal, `openSpots`, `takeStep` (three test steps, route A only).

## Next

1. `takeStep`: loop rooms lack `side: 1`; stories need it.
2. Walk until next to Goal.
3. Guide it: `pick` by weight, favour closer to Goal, less weight for going straight (no corridors).
4. Only step where Goal is still reachable, within a bounding box.
5. Route B: side -1, label routeB, avoids A. If it cannot get through, redo both.

## Later

- Pick the story before drawing. hub: keep the middle clear, then spokes. Room type `hub`.
- Start needs `story` and `routeASide` (1) for populate. Then detours and dead ends.
- Objects pass: skip rooms with `hasKey`.
- Delete unused size settings.

## Open, ask Jess

- redHerringBoss: who places it, now that rules do not.
- brawnOrBrain is missing from stories.txt.
- `gymMax` is 9 in generate.js, 12 in the grammar.

## Traps

- Do not set `position` in generate; `walkLoopNodes` does.
- Dev server can serve stale workbench code: re-save the file.
