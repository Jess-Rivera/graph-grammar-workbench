# Handoff: graph-grammar-workbench fork

Last updated: 2026-12-13 (Claude Code, home). Rewrite this file each session; do not append.

## What this repo is for

- Jess's fork of the Kiberon graph grammar editor. It is a sketch tool for map rules for PokeSurvivor #130 (C:/dev/pokesurvivor_fork, branch `explore/130-test-maps`). No code from here goes into PokeSurvivor; its own engine is `tools/map-graph.js` there.
- Fork only: nothing goes upstream. Do not touch the Rust port (`packages/graph-grammar-native`).
- In this repo, build what Jess asks directly. The PokeSurvivor plan-then-OK workflow does not apply here.
- How-to docs: `docs/src/content/docs/` (authoring-rules, strategies, concepts, matching).

## Run it

- `start-dev.bat` (repo root) starts the Vite dev server on port 5173 and opens the browser.
- Live mirror: while the dev server runs, the page writes `working/live.grammar.json` (rules, axiom, globals) and `working/live.graph.json` (the graph on screen plus the run's global values). Read these to see Jess's workspace. They are gitignored.
- Do not open the page in a fresh headless browser: it posts a blank grammar over the mirror. Jess's tab fixes it on the next edit or refresh.

## What Jess is building

- A base rule set shared by every gym map, plus signature (modifier) rules per map on top. Modules (several grammars loaded at once) are the likely way to layer them.
- Current experiment, `cyclic-base` (live mirror): the axiom is Start, two routes, Tip (a loop). R0 Split marks the optimal route (`Path`, `pathPos`) and the side route (`nPath`, `npathPos`). R1.1 Grow and R1.2 Stop share priority 999 (weights 2:1).
- Globals now set the route lengths: `pathMin` 7, `pathMax` 12, `npathMin` 10, `npathMax` 15. Grow checks `pathPos lt pathMax`, Stop checks `pathPos gte pathMin`. They are ticked writable; they can be protected, since no rule writes them.
- The spine-first set (Extend, Seal, Branch Sprout, 2:2 Loop) is saved as `working/spine-base.grammar.json`.
- Goal: maps that are "thoroughly interesting". Ideas on the table: rules that rewrite links (not only add leaves), loop themes (lock and key, long way vs gauntlet, one-way valve, nested loop), variable-length wrong turns, loop backs near `branchHome`.

## Known traps

- Grow must add the new Path next to the `Tip`, or `pathPos` stops being a true position (a mid-chain insert gives duplicates).
- A Graph view prop edit changes only the live graph. Use "Pin as start" to make it the axiom.
- Under `random` strategy, priorities do nothing.

## Fork features added this session (not committed yet)

- New edges in the rule editor default to undirected.
- The live mirror (`apps/web/vite.config.ts` plugin plus `apps/web/src/main.tsx`).
- Grammar globals: Globals panel (name, start value, writable box, unchecked means protected, current run value). A value box in predicates, Set properties and random min/max takes a number or a global (`◆ name +n`). Rule-level "Set globals (on apply)" shows in the inspector when nothing is selected. Rules with a missing or protected global get a warning chip. Engine: `packages/graph-grammar/src/globals.ts`, tests in `tests/globals.test.ts`.

## Open

- Module override rule for globals (now the first module wins on a name clash). Jess: "deal with that later".
- Commit the work above (Jess decides one commit or one per feature).
