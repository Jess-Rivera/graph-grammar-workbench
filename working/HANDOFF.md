# Handoff: graph-grammar-workbench fork

Last updated: 2026-12-13, end of the fourth session (Claude Code, home). Rewrite this file each session; do not append.

## What this repo is for

- Jess's fork of the Kiberon graph grammar editor. It is a sketch tool for map rules for PokeSurvivor #130 (C:/dev/pokesurvivor_fork, branch `explore/130-test-maps`). No code from here goes into PokeSurvivor; its own engine is `tools/map-graph.js` there.
- Fork only: nothing goes upstream. Do not touch the Rust port (`packages/graph-grammar-native`). It does not understand the fork's grammar extensions (global max apps, gap bounds).
- In this repo, build what Jess asks directly. The PokeSurvivor plan-then-OK workflow does not apply here.
- Jess is learning grammar authoring. Explain rule bugs and engine behaviour; do not offer to write or import grammars for them. Editor and engine features are still built on request.
- Jess is new to expressions, conditions and path links (added this session) and asked for help while learning them. Single example expressions against their own props are fine; whole rules are not. Always give a rule's full current name: Jess renumbers rules, and the names in this file go stale.
- How-to docs: `docs/src/content/docs/` (authoring-rules, strategies, concepts, matching).

## Run it

- `start-dev.bat` (repo root) starts the Vite dev server on port 5173 and opens the browser.
- Live mirror: while the dev server runs, the page writes `working/live.grammar.json` (rules, axiom, globals) and `working/live.graph.json` (the graph on screen plus the run's global values). Read these to see Jess's workspace. They are gitignored.
- To answer "why doesn't rule X fire", run the real matcher on the mirror instead of reasoning by hand. Node 22 can run the engine source directly: a scratch `.ts` script that imports `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, builds `new GraphIndex(liveGraph)` and calls `findMatches(rule.id, rule.lhs, idx, { globals: liveGraph.globals })`, run with `node --experimental-strip-types --no-warnings`. Strip predicates or relations one at a time to find the blocker. (`tsx` is not installed.) Keep engine source strip-types safe: no TS parameter properties, enums or namespaces.
- Do not open the page in a plain fresh browser: it posts a blank grammar over the mirror. To check UI safely, use Playwright with Edge (`chromium.launch({ channel: 'msedge' })`; the bundled Chromium is not downloaded) and block the mirror with `page.route('**/__mirror/**', r => r.abort())`.
- Jess checks layout and visual changes in the live tab (hot reload). Do not run headless sims or Playwright to tune them; run typecheck and tests, then hand off.
- A refresh of Jess's tab is safe: the grammar autosaves to localStorage, also on page unload. Ask for one when a change does not show.
- Something in Jess's setup sometimes rewrites non-ASCII in a .tsx file as `\u` escapes after an edit. Harmless in JS strings, but it shows literally in JSX text. Keep symbols in JSX as `{'\u2212'}` expressions or plain ASCII.
- Run Prettier on single files, not folders: on folders it rewrites CRLF line endings in files nobody edited. The commit hook (lint-staged) runs Prettier and ESLint on staged files.
- Checks: `npx vitest run` and `npx tsc --noEmit -p .` in `packages/graph-grammar` and `packages/graph-grammar-react`; `npx tsc --noEmit -p .` in `apps/web`.

## What Jess is building

- A base rule set shared by every gym map, plus signature (modifier) rules per map on top. Modules (several grammars loaded at once) are the likely way to layer them.
- Plan: this tool generates map structure only (nodes, links, the props that steer growth). A later "phase 2" takes the finished map and computes values such as danger averages over neighbours.
- Scope decided this session: rules now have expressions, but bounded. In: arithmetic over the matched nodes' props, `this` and globals. Out: variables, loops, if/else, and reading beyond the matched nodes (except `dist`, a step count). Map-wide values stay in phase 2.
- Goal: maps that are "thoroughly interesting".

### Current grammar: `cyclic-base` (live mirror; read it, names change)

At the end of this session (Jess renamed and added rules since the third session):

| Tier      | Rules                                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1000      | R0.0 Set Path Globals                                                                                                          |
| 999 / 998 | R1.1 Grow Path, R1.2 Grow nPath, R1.3 Stop Path → Gym                                                                          |
| 900       | R2.1a Path Dead End Start, R2.1b nPath Dead End Start                                                                          |
| 899       | R2.2a Path Loop CorridorTIp, R2.2b nPath Loop CorridorTIp (now with a `pathPos lt pathPos` relation so each pair matches once) |
| 898       | R2.3 Loop Corridor Growth                                                                                                      |
| 897 / 896 | R2.4 Convert branchDead, R2.4.1 Joined branchDead to Loop                                                                      |
| 895       | R2.5a Path DeadEnd, R2.5b nPath DeadEnd (max 2 each; add `Dead End` off nodes with no branch)                                  |
| 0         | Z1 / Z2 relabel corridor parts to `Corridor`, Z3 Prune branchDead                                                              |

- Leftovers Jess can now clean with the new panel: R2.3 has two orphan `rootPos` relations and a left-side `corridorLeft` Set property; R2.4.1 has a left-side `branchDeadJoined` Set property.
- Earlier this session (before R2.5 and Z3): 225 of 500 seeds ended with no `branchDead`. Unlimited corridor rules plus Convert eat every branch. Suggested fixes: cap the corridor rules, or a "reserve" rule in its own tier between branch growth and corridors (`branchDead` to `DeadEnd`, max apps a global). Jess's R2.5 rules add dead ends afterwards instead.
- Idea explained, not built by Jess yet: each corridor node knows which end it is nearer. Name R2.3's `*` node `prev`, count `corridorStep` up from the near end, compare with `corridorLeft` in a condition (or split R2.3 in two).

## Next: rules Jess plans to add

Jess builds them; explain and debug, do not write them.

1. Route tags (`route: gauntlet` / `long`) set while the routes grow.
2. One-way shortcut back from near the Gym (`pathPos gte =pathLen - 1`), with a condition like `dist(near, far) >= 4`.
3. Sight line (a `kind: vista` edge) between the routes, capped at 1.
4. Purpose for dead ends (reward / rest), deeper ones first.
5. Final renames. Lock and key, and small nested loops, are signature sets.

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

## Known traps (expressions)

- A node used in an expression needs a name: its **Name in expressions**, or a label that is one plain word and unique in the pattern. `*`, repeated labels and labels with spaces have no default name.
- Max apps compares firings so far against the cap, so a fractional cap rounds up in effect (`=pathLen / 2` at 3.5 allows 4). Use `floor`.
- Missing props or globals give null; any comparison with null is false, so the rule silently does not match.
- A path link is a check only and ignores predicates; it uses the fewest steps between its ends.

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
- 0dc85c5:
  - Expressions (`packages/graph-grammar/src/expr.ts`, tests in `tests/expr.test.ts`): `PropExpr` kind `expr`, `Offset` and predicate values take `{ expr }`, `PatternGraph.conditions`, `PatternNode.ref`. Set writes read a snapshot from before the rule. Predicates that read other nodes are deferred to the full match.
  - Path links: `PatternEdge.path { min, max, via }`, checked by BFS (`hostDist` in match.ts) when the second end is bound; RHS edges mapped from one are skipped.
  - Editor: `=` in value boxes (`ValueOrGlobalInput`), `ExprTextInput` with live checks (`exprCheck.ts`, reach set per selection in the Inspector), Conditions list, Name in expressions, path link fields, dotted path links on the canvas, expression chip (`ruleExprs.ts`), renames inside expressions.
  - Leftovers panel and chip (`leftovers.ts`).
  - Docs: `docs/src/content/docs/guides/expressions.md`.

## Open

- Module override rule for globals (now the first module wins on a name clash). Jess: "deal with that later".
- Phase 2 value pass on finished maps. Not started.
- The old forms (increment, gap bound, prop bounds) still exist beside expressions. Offered to take them out of the menus; Jess has not decided.
- NAC conditions work in the engine but have no editor UI.
- PokeSurvivor's `tools/map-graph.js` knows none of the expression or path link features.
- Possible later: an RHS "repeat as a chain" node (one-rule corridors). Offered; Jess prefers the two-step rules for now.
