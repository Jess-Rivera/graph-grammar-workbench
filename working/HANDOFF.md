# Handoff: graph-grammar-workbench fork

Last updated: 2026-12-13, end of the fifth session (Claude Code, home). Rewrite this file each session; do not append.

## What this repo is for

- Jess's fork of the Kiberon graph grammar editor. It is a sketch tool for map rules for PokeSurvivor #130 (C:/dev/pokesurvivor_fork, branch `explore/130-test-maps`). No code from here goes into PokeSurvivor; its own engine is `tools/map-graph.js` there.
- Fork only: nothing goes upstream. Do not touch the Rust port (`packages/graph-grammar-native`). It does not understand the fork's grammar extensions (globals, expressions, rule text).
- In this repo, build what Jess asks directly. The PokeSurvivor plan-then-OK workflow does not apply here.
- Jess is learning grammar authoring. Explain rule bugs and engine behaviour; do not offer to write or import grammars for them. Editor and engine features are still built on request.
- Single example lines against Jess's own props are fine; whole rules are not. Always give a rule's full current name: Jess renumbers rules, and names in this file go stale.
- Jess thinks in pseudocode and pushes back on invented names: they rejected `between` and `diff` (use chained comparisons and `abs`). Prefer plain operators and the smallest set of functions.
- How-to docs: `docs/src/content/docs/` (authoring-rules, strategies, concepts, matching, guides/expressions, guides/rule-text).

## Run it

- `start-dev.bat` (repo root) starts the Vite dev server on port 5173 and opens the browser.
- Live mirror: while the dev server runs, the page writes `working/live.grammar.json` (rules, axiom, globals) and `working/live.graph.json` (the graph on screen plus the run's global values). Read these to see Jess's workspace. They are gitignored.
- To answer "why doesn't rule X fire", run the real matcher on the mirror. Node 22 runs the engine source directly: a scratch `.ts` script importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, `new GraphIndex(liveGraph)`, `findMatches(rule.id, rule.lhs, idx, { globals: liveGraph.globals })`, run with `node --experimental-strip-types --no-warnings`. Keep engine source strip-types safe: no TS parameter properties, enums or namespaces.
- To run react-package code (e.g. `ruleText.ts`) from node, copy it to the scratchpad with `from 'graph-grammar'` rewritten (sed) to the engine source URL above; the package import resolves to a missing dist otherwise.
- Do not open the page in a plain fresh browser: it posts a blank grammar over the mirror. If UI must be checked by script, use Playwright with Edge (`channel: 'msedge'`) and block `**/__mirror/**`.
- Jess checks layout and visual changes in the live tab (hot reload). Do not run headless sims or Playwright to tune them; run typecheck and tests, then hand off. A refresh of Jess's tab is safe (autosave to localStorage).
- Something in Jess's setup sometimes rewrites non-ASCII in a .tsx file as `\u` escapes after an edit. Keep symbols in JSX as `{'\u2212'}` expressions or plain ASCII.
- Editing via Bash heredocs: escapes like `\n`, `\t`, `\s` inside Python strings come out as real characters in the file. Use the Edit/Write tools for any line with a backslash.
- Run Prettier on single files, not folders (folders rewrite CRLF in untouched files). The commit hook (lint-staged) runs Prettier and ESLint on staged files.
- Checks: `npx vitest run` and `npx tsc --noEmit -p .` in `packages/graph-grammar` (153 tests) and `packages/graph-grammar-react` (64 tests); `npx tsc --noEmit -p .` in `apps/web`.

## What Jess is building

- A base rule set shared by every gym map, plus signature (modifier) rules per map on top. Modules (several grammars loaded at once) are the likely way to layer them.
- This tool generates map structure only (nodes, links, the props that steer growth). A later "phase 2" takes the finished map and computes values such as danger averages over neighbours.
- Expression scope: arithmetic over the matched nodes' props and globals, plus `dist` and `degree`. No loops, no if/else, no reading beyond the matched nodes. Map-wide values stay in phase 2.
- Goal: maps that are "thoroughly interesting".

### Current grammar: `cyclic-base` (live mirror; read it, names change)

Jess is rebuilding the branch stage with the new rule text. At session end:

| Tier      | Rules                                                                                    |
| --------- | ---------------------------------------------------------------------------------------- |
| 1000      | R0.0 Set Path Globals                                                                    |
| 999 / 998 | R1.1 Grow Path, R1.2 Grow nPath, R1.3 Stop Path → Gym                                    |
| 900       | aR2.1a Path Branch, aR2.1b nPath Branch (on; max apps `=floor(pathLen * 0.8)` and npath) |
| 895-900   | R2.1a/b Dead End Start, R2.2a/b Loop CorridorTip, R2.3, R2.4, R2.4.1, R2.5a/b (all off)  |
| 0         | Z1, Z2, Z3 (off)                                                                         |

- Rules convert to text the first time Jess opens each one, so the off rules still hold old panels until opened.
- aR2.1b had a half-made relation with blank keys; it converts to `abs(nPath1."" - nPath2."") <= 0`, which blocks the rule. Jess was told to finish or delete that line.
- After conversion a seed gives a different map than before (dice order changed); the averages over 3,000 seeds matched exactly, Loop counts within noise.
- Backup of the grammar from before conversion: `working/cyclic-base.before-rule-text.grammar.json` (untracked, not committed on purpose).
- Measured earlier this session: cross-route joins in R2.4 are intentional (they join at the same Pos so a jump is never a shortcut); within 3 is break-even. Branch density now 14.5 branches and 41.7 corridor nodes per map; a 0.6 share would give about 7.8 and 18.3.

## Next: rules Jess plans to add

Jess builds them; explain and debug, do not write them.

1. Route tags (`route: gauntlet` / `long`) set while the routes grow.
2. One-way shortcut back from near the Gym, with a check like `dist(near1, far1) >= 4`.
3. Sight line (a `kind: vista` edge) between the routes, capped at 1.
4. Purpose for dead ends (reward / rest), deeper ones first.
5. Each corridor node knowing which end it is nearer (count a step prop up from the near end, compare with `corridorLeft` in Checks).
6. Final renames. Lock and key, and small nested loops, are signature sets.

## How rule text works (5079461)

- **Checks box** under the LHS and under each NAC (`PatternGraph.checks`): one expression per line, all true. A lone `=` compares here. Each line is tested as soon as every node it names is bound (`checksAt` in match.ts).
- **Changes box** under the RHS (`Rule.script`, parsed in `packages/graph-grammar/src/script.ts`): `before:` lines only name values, read before any change; `on:` lines run top to bottom after the structural rewrite, each seeing the ones above. `=`, `++`, `--`, `+=`, `-=`, `*=`, `/=`, `remove node.key`, globals by bare name (writable only). Lines before a header count as `on:`. Indentation does not matter.
- Operators: `== != < <= > >=` (chains: `1 < x <= 4`), `+ - * / %`, `and or not`, `x in (a, b)`, `//` comments. Functions: `abs floor ceil round min max clamp exists randInt randFloat dist degree counter contains matches`.
- `degree(a)`: links of a node in the map. Replaces Exact degree (removed from the Inspector; converted to `degree(x) == n`). In `before:` it reads before the change, in `on:` after.
- **Names**: every node gets label + number (`nPath1`, `any1` for `*`), grey on the canvas. Numbers never reused (`Rule.refSeq`). Kept RHS nodes use the LHS name; relabels show `branchDead1 → Corridor Transition`. Rename in the Inspector; text follows (`ensureNames`, `renameRefInTexts` in `packages/graph-grammar-react/src/ruleText.ts`).
- **Conversion** (`convertRuleToText`): exact degree, predicates, relations, conditions → checks; node Set properties and Set globals → `on:` lines. Where the old panels read from before the rule (same node's own values, expressions, Set globals) the line reads an `old_ref_key` local in `before:`. A new node saw an earlier kept node's new value, and still does. Link predicates and link Set properties stay in the Inspector.
- **Canvas** (`EditorCanvas.tsx`, `model.ts`, `RuleTextPanel.tsx` → `RuleTextBox`, `CodeBox.tsx`): each box sits in a foreignObject under its panel, pans and zooms with it, grows with its lines (measured height pushes the NAC row down). Panels widen to the longest line: LHS leftward, RHS and NACs rightward (`PanelGeom.ox` is the node origin, `x0`/`w` the frame). Title row is a drag handle (moves panel + box, saved in `Rule.panelPos`; double-click resets). The view size uses a fixed box height so typing never rescales the view.
- Autocomplete: names in reach, `before:` locals, globals, functions, keywords; after `name.` the prop keys seen on that label (live map, start graph, every rule's writes). Ctrl+Space opens it. Problems mark line numbers; the rule list shows a **text** chip.
- Rule header folds to the name row (`gg.ruleHeaderCollapsed` in localStorage).

## Known traps

- Grow must add the new node next to the tip it grows from, or a position or countdown stops being true.
- `lt max` caps a count at `max`; `lte max` allows `max + 1`.
- Two LHS nodes never match the same host node.
- Missing props or globals give nothing; a comparison with nothing is false, so the rule silently does not match.
- Max apps compares firings so far against the cap; a fractional cap rounds up in effect. Use `floor`. Max apps 0 means unlimited, also from a global that rolled 0.
- A path link is a check only and uses the fewest steps between its ends.
- Weights alone cannot give an even length spread. Roll the length into a global instead.
- A Graph view prop edit changes only the live graph. Use "Pin as start" to make it the axiom.
- Under `random` strategy, priorities do nothing.

## Fork features (commits)

- 79577d8 globals, live mirror, undirected new edges. 94a9a88 offsets take globals. 46ee961 label pulls for the force layout. 385de70 max apps from a global. 083d1ff gap bounds, expression rows, movable Inspector. 052a4fe Inspector re-docks per selection.
- 0dc85c5 expressions (`expr.ts`), path links (`PatternEdge.path`, `hostDist`), leftovers panel (`leftovers.ts`), docs guides/expressions.
- 5079461 rule text (above), `degree()`, panels on the canvas move and widen, foldable header, fix for a duplicate React key that left the previous rule's header on screen.

## Open

- Jess has not seen the latest canvas layout live yet: check that boxes, widening, the drag handle and the autocomplete list (drawn inside the zoomed canvas) look right at different zooms.
- `globalRefs.ts`: renames cover the text boxes, and the rule chip shows text problems, but `globalsReadBy` / `globalProblems` (the **global** chip and Globals panel usage) do not yet read the text boxes (`textGlobals` in ruleText.ts is ready for it).
- Link props (edge predicates, edge Set properties) still live in the Inspector; Jess agreed to leave them for now.
- The old Set property forms (increment, gap bound, prop bounds) still exist in the engine for unconverted rules and imports.
- Module override rule for globals (first module wins on a name clash). Jess: "deal with that later".
- Phase 2 value pass on finished maps. Not started.
- PokeSurvivor's `tools/map-graph.js` knows none of the expression, path link or rule text features.
