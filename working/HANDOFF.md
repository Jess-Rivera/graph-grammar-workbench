# Handoff: graph-grammar-workbench fork

Last updated: 2026-12-13, end of the third session (Claude Code, home). Rewrite this file each session; do not append.

## What this repo is for

- Jess's fork of the Kiberon graph grammar editor. It is a sketch tool for map rules for PokeSurvivor #130 (C:/dev/pokesurvivor_fork, branch `explore/130-test-maps`). No code from here goes into PokeSurvivor; its own engine is `tools/map-graph.js` there.
- Fork only: nothing goes upstream. Do not touch the Rust port (`packages/graph-grammar-native`). It does not understand the fork's grammar extensions (global max apps, gap bounds).
- In this repo, build what Jess asks directly. The PokeSurvivor plan-then-OK workflow does not apply here.
- Jess is learning grammar authoring. Explain rule bugs and engine behaviour; do not offer to write or import grammars for them. Editor and engine features are still built on request.
- How-to docs: `docs/src/content/docs/` (authoring-rules, strategies, concepts, matching).

## Run it

- `start-dev.bat` (repo root) starts the Vite dev server on port 5173 and opens the browser.
- Live mirror: while the dev server runs, the page writes `working/live.grammar.json` (rules, axiom, globals) and `working/live.graph.json` (the graph on screen plus the run's global values). Read these to see Jess's workspace. They are gitignored.
- To answer "why doesn't rule X fire", run the real matcher on the mirror instead of reasoning by hand. Node 22 can run the engine source directly: a scratch `.ts` script that imports `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, builds `new GraphIndex(liveGraph)` and calls `findMatches(rule.id, rule.lhs, idx, { globals: liveGraph.globals })`, run with `node --experimental-strip-types --no-warnings`. Strip predicates or relations one at a time to find the blocker. (`tsx` is not installed.)
- Do not open the page in a plain fresh browser: it posts a blank grammar over the mirror. To check UI safely, use Playwright with Edge (`chromium.launch({ channel: 'msedge' })`; the bundled Chromium is not downloaded) and block the mirror with `page.route('**/__mirror/**', r => r.abort())`.
- Jess checks layout and visual changes in the live tab (hot reload). Do not run headless sims or Playwright to tune them; run typecheck and tests, then hand off.
- A refresh of Jess's tab is safe: the grammar autosaves to localStorage, also on page unload. Ask for one when a change does not show.
- Something in Jess's setup sometimes rewrites non-ASCII in a .tsx file as `\u` escapes after an edit. Harmless in JS strings, but it shows literally in JSX text. Keep symbols in JSX as `{'\u2212'}` expressions or plain ASCII.
- Run Prettier on single files, not folders: on folders it rewrites CRLF line endings in files nobody edited. The commit hook (lint-staged) runs Prettier and ESLint on staged files.
- Checks: `npx vitest run` and `npx tsc --noEmit -p .` in `packages/graph-grammar` and `packages/graph-grammar-react`; `npx tsc --noEmit -p .` in `apps/web`.

## What Jess is building

- A base rule set shared by every gym map, plus signature (modifier) rules per map on top. Modules (several grammars loaded at once) are the likely way to layer them.
- Plan: this tool generates map structure only (nodes, links, the props that steer growth). A later "phase 2" takes the finished map and computes values such as danger averages over neighbours. So no general math here; the gap bound is the one narrow exception, added on request.
- Goal: maps that are "thoroughly interesting". Jess is happy with how `cyclic-base` looks so far.

### Current grammar: `cyclic-base` (live mirror)

Axiom: Start, two routes, Tip (a loop). Strategy `priority`. Higher tiers run to exhaustion before lower ones.

| Tier | Rules                                                                                                                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1000 | R0.0 Set Path Globals: splits the routes (`Path`/`pathPos`, `nPath`/`npathPos`), rolls `pathLen = randInt(pathMin, pathMax)`, `npathLen = randInt(pathMax + npathMinAdj, pathMax + npathMaxAdj)`                                           |
| 999  | R1.1 Grow Path, R1.2 Grow nPath: no predicates, max apps `pathLen` / `npathLen`                                                                                                                                                            |
| 998  | R1.3 Stop Path → Gym: Tip becomes Gym (plus a `Pre-Gym`) once both grows are spent                                                                                                                                                         |
| 900  | R2.1 / R2.2 Dead End Start: `branchDead` leaves off Path / nPath (`pathBranchCount lt pathBranchMax`), max apps `pathLen` / `npathLen`; each branch gets `rootPos`                                                                         |
| 899  | R2.1.1 / R2.2.1 Loop CorridorTip: two free `branchDead` on different Path (or nPath) nodes with `rootPos` `beyond 1` and `within 4` become `Corridor Transition`s with a `corridorTip` between; `corridorLeft = randInt(gap + 1, gap × 2)` |
| 898  | R2.4 Loop Corridor Growth: `corridorTip` (`corridorLeft gt 0`) grows `Corridor` nodes toward the far `Corridor Transition`                                                                                                                 |
| 897  | R2.3 Convert branchDead (max 4): joins two `branchDead` within 3 with an edge, sets `branchDeadJoined`                                                                                                                                     |
| 896  | R2.3.1 branchDead → branch: relabels joined ones                                                                                                                                                                                           |

- Globals: `pathMin` 5, `pathMax` 7, `npathMinAdj` 1, `npathMaxAdj` 2, `pathBranchMax` 2, `npathBranchMax` 2 (protected); `pathLen`, `npathLen` (writable).
- Jess moved the corridor rules above Convert this session, so corridors get first pick of the free branches.
- Known and accepted: the grow caps count firings and R0.0 already makes the first node, so a route ends at `pathLen + 1` nodes.
- Whether a corridor forms on a side depends on where the random branches land; some seeds have no pair in the `beyond 1` / `within 4` window. That is expected, not a bug.
- Small things Jess may still want to tidy (raised, not required): R2.4 still carries the two `rootPos` relations copied from R2.2.1 (they name nodes not in its pattern, so the engine ignores them); `corridorLeft gt 0` gives the roll + 1 corridor nodes; the corridor max is `gap × 2`, not `(gap + 1) × 2` (that needs the `+ n` slot, not `+ x`).
- The spine-first set (Extend, Seal, Branch Sprout, 2:2 Loop) is saved as `working/spine-base.grammar.json`.

## Next session: rules Jess plans to add

Suggested at the end of this session, in rough order of payoff. Jess builds them; explain and debug, do not write them.

1. **Finishing renames (lowest priority).** Leftover working labels to final ones: `corridorTip` to `Corridor`, unjoined `branchDead` to `DeadEnd`, `Corridor Transition` to its final name. Gives signature sets a fixed vocabulary.
2. **Purpose for dead ends.** Turn some `DeadEnd`s into reward or rest spots, capped (max apps or a `rewardMax` global), optionally only deep ones (`rootPos gte` a global).
3. **Long way vs gauntlet tags.** Tag each node with its route (`route: gauntlet` on the shorter Path, `route: long` on nPath) through Set properties while the routes grow, so phase 2 can weight danger and resources.
4. **One-way shortcut back.** A late rule adding a directed link from near the Gym back toward a route's start. First rule that rewrites links rather than adding nodes.
5. **Lock and key** (likely a signature set, not base). Key on a dead end of one route, lock on a link of the other near the Gym (`npathPos gte npathLen` with a `+ -1` offset); a `hasKey` global plus a NAC keeps it one pair.
6. **Small nested loops** (likely signature). Replace a link A–B with a diamond A–X–B, A–Y–B; hard cap of 1 or 2, kept away from Start and the Gym.

Suggested tiers: skeleton 1000–998, branches 900, joins and corridors 89x, features 800s, finishing renames lowest.

## Known traps

- Grow must add the new node next to the tip it grows from, or a position or countdown stops being true. A grow rule that deletes its tip and rebuilds the chain can fire only once per chain (R2.2.2 hit this).
- A predicate with an empty value box never passes for `gt`/`lt`/`gte`/`lte` (it compares against `""`).
- `lt max` caps a count at `max`; `lte max` allows `max + 1`. A later predicate like `count gt 1` then only passes at exactly `max` (this blocked R2.2.1).
- Two LHS nodes never match the same host node. Two branches off one parent cannot fill a pattern that needs two different parents.
- Relations that name nodes not in the pattern are ignored silently (common after copying a rule).
- All Set globals and Set properties in one rule read the values from before the rule fired. A write cannot feed another write in the same rule; use a later rule.
- Node "Set properties" writes that node's prop, not a global of the same name. New nodes from `increment` copy only the one key.
- Max apps 0 means unlimited, also when it comes from a global that rolled 0.
- Weights alone cannot give an even length spread. Roll the length into a global instead.
- A Graph view prop edit changes only the live graph. Use "Pin as start" to make it the axiom.
- Under `random` strategy, priorities do nothing.

## Fork features

- 79577d8: grammar globals (Globals panel, ◆ global in value boxes, rule-level Set globals, warning chips; engine in `packages/graph-grammar/src/globals.ts`, tests in `tests/globals.test.ts`), the live mirror, undirected new edges.
- 94a9a88: every `+` offset takes a number or a global (`Offset`); "◆ Set globals" button; batch results box; Globals panel reorder.
- 46ee961: label pulls for the force layout (Layout settings: per-label angle dial, 0 right, 90 up, plus a strength slider). Saved in workbench settings, not the grammar.
- 385de70: a rule's max apps takes a number or a global, read live when the rule is considered; a missing global blocks the rule.
- 083d1ff:
  - Gap bound for randInt / randFloat: `(|A.key − B.key| + n) × m + x` (`GapRef`: `gap.a`, `gap.b`, `add`, `mul`, `plus`). Missing prop or global gives null.
  - A Set property / Set global row shows its expression as text (`exprText.ts`) with an Edit button; Edit opens a draggable, resizable `FloatingPanel` with one line per part (`ExprEditor.tsx`).
  - The Inspector moves by its top bar and resizes from its corner.
- 052a4fe: the Inspector re-docks opposite the edited panel on every selection; a drag lasts until the next selection. Only its size is saved (`gg.inspectorSize`).

## Open

- Module override rule for globals (now the first module wins on a name clash). Jess: "deal with that later".
- Phase 2 value pass on finished maps. Not started.
- Relation values cannot read a node prop as the offset (only number or global). Not requested.
- Possible later: an RHS "repeat as a chain" node (one-rule corridors). Offered; Jess prefers the two-step rules for now.
