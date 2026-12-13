# Handoff: graph-grammar-workbench fork

Last updated: 2026-12-13, second session (Claude Code, home). Rewrite this file each session; do not append.

## What this repo is for

- Jess's fork of the Kiberon graph grammar editor. It is a sketch tool for map rules for PokeSurvivor #130 (C:/dev/pokesurvivor_fork, branch `explore/130-test-maps`). No code from here goes into PokeSurvivor; its own engine is `tools/map-graph.js` there.
- Fork only: nothing goes upstream. Do not touch the Rust port (`packages/graph-grammar-native`).
- In this repo, build what Jess asks directly. The PokeSurvivor plan-then-OK workflow does not apply here.
- Jess is learning grammar authoring. Explain rule bugs and engine behaviour; do not offer to write or import grammars for them. Editor and engine features are still built on request.
- How-to docs: `docs/src/content/docs/` (authoring-rules, strategies, concepts, matching).

## Run it

- `start-dev.bat` (repo root) starts the Vite dev server on port 5173 and opens the browser.
- Live mirror: while the dev server runs, the page writes `working/live.grammar.json` (rules, axiom, globals) and `working/live.graph.json` (the graph on screen plus the run's global values). Read these to see Jess's workspace. They are gitignored.
- Do not open the page in a plain fresh browser: it posts a blank grammar over the mirror. To check UI safely, use Playwright with Edge (`chromium.launch({ channel: 'msedge' })`; the bundled Chromium is not downloaded) and block the mirror with `page.route('**/__mirror/**', r => r.abort())`.
- A refresh of Jess's tab is safe: the grammar autosaves to localStorage, also on page unload. Ask for one when a change does not show (it happened with the globals grip).
- Run Prettier on single files, not folders: on folders it rewrites CRLF line endings in files nobody edited.

## What Jess is building

- A base rule set shared by every gym map, plus signature (modifier) rules per map on top. Modules (several grammars loaded at once) are the likely way to layer them.
- Plan: this tool generates map structure only (nodes, links, the props that steer growth). A later "phase 2" takes the finished map and computes values such as danger averages over neighbours. So no multi-node math (`calc` / avg) here for now.
- Current experiment, `cyclic-base` (live mirror): the axiom is Start, two routes, Tip (a loop). Strategy `priority`.
  - R0.0 Set Path Globals (priority 1000) splits the routes (`Path`/`pathPos`, `nPath`/`npathPos`) and rolls `pathLen = randInt(pathMin, pathMax)` and `npathLen = randInt(pathMax + npathMinAdj, pathMax + npathMaxAdj)`.
  - R1.1 Grow Path (w2) while `pathPos lt pathLen`. R1.3 Grow ¬Path (w4) while `npathPos lt npathLen`. R1.2 Stop Path (w1) turns Tip into Gym when `pathPos gt pathMin` and `npathPos gt pathPos`. All three at priority 999.
  - Globals: `pathMin` 7, `pathMax` 10, `npathMinAdj` 1, `npathMaxAdj` 5 (protected); `pathLen`, `npathLen` (writable).
  - Noticed, not raised yet: Stop still checks `gt pathMin`, not `pathLen`, so it can fire before Path reaches its rolled length, and the 2:1 weights still shape the length. Jess may be mid-change.
- The spine-first set (Extend, Seal, Branch Sprout, 2:2 Loop) is saved as `working/spine-base.grammar.json`.
- Goal: maps that are "thoroughly interesting". Ideas on the table: rules that rewrite links (not only add leaves), loop themes (lock and key, long way vs gauntlet, one-way valve, nested loop), variable-length wrong turns, loop backs near `branchHome`.

## Known traps

- Grow must add the new Path next to the `Tip`, or `pathPos` stops being a true position.
- A predicate with an empty value box never passes for `gt`/`lt`/`gte`/`lte` (it compares against `""`). This silently killed R1.2 once.
- All Set globals and Set properties in one rule read the values from before the rule fired. A write cannot feed another write in the same rule; use a later rule.
- Node "Set properties" writes that node's prop, not a global of the same name. New nodes from `increment` copy only the one key.
- Weights alone cannot give an even length spread (stop chance per step makes a geometric curve). Roll the length into a global instead.
- A Graph view prop edit changes only the live graph. Use "Pin as start" to make it the axiom.
- Under `random` strategy, priorities do nothing.

## Fork features

- 2026-12-13 (79577d8): grammar globals (Globals panel, ◆ global in value boxes, rule-level Set globals, warning chips; engine in `packages/graph-grammar/src/globals.ts`, tests in `tests/globals.test.ts`), the live mirror, undirected new edges.
- 2026-12-13 (94a9a88):
  - Every `+` offset takes a number or a global (`Offset` type): after a global reference, after a prop bound in randInt/randFloat, and as a relation's value. A missing offset global makes the check fail or the write `null`.
  - "◆ Set globals" button beside "+ NAC" in the rule editor opens the rule-level inspector (it was unreachable before).
  - Batch results: stats box (counts, label chips) plus the avg/min/max table in one box, then the run selector, seed line and chips. The rail's stats box hides while a batch is loaded.
  - Globals panel rows reorder by dragging the grip.

## Open

- Module override rule for globals (now the first module wins on a name clash). Jess: "deal with that later".
- Phase 2 value pass on finished maps (see above). Not started.
- Relation values cannot read a node prop as the offset (only number or global). Not requested.
