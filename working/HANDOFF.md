# Handoff: graph-grammar-workbench fork

Last updated: 2026-12-13, end of the sixth session (Claude Code, home). Rewrite this file each session; do not append.

## What this repo is for

- Jess's fork of the Kiberon graph grammar editor. It is a sketch tool for map rules for PokeSurvivor #130 (C:/dev/pokesurvivor_fork, branch `explore/130-test-maps`). No code from here goes into PokeSurvivor; its own engine is `tools/map-graph.js` there.
- Fork only: nothing goes upstream. Do not touch the Rust port (`packages/graph-grammar-native`). It does not understand the fork's grammar extensions (globals, expressions, rule text).
- In this repo, build what Jess asks directly. The PokeSurvivor plan-then-OK workflow does not apply here.
- Jess is learning grammar authoring. Explain rule bugs and engine behaviour; do not offer to write or import grammars for them. Single example lines against Jess's own props are fine (they asked for check lines this session and used them); whole rules are not. Always give a rule's full current name: Jess renumbers rules.
- Jess thinks in pseudocode and pushes back on invented names: they rejected `between` and `diff` (use chained comparisons and `abs`). Prefer plain operators and the smallest set of functions.
- How-to docs: `docs/src/content/docs/` (authoring-rules, strategies, concepts, matching, guides/expressions, guides/rule-text).

## Decided this session: map model

- PokeSurvivor maps are **Hades-style rooms joined by warp doors, with backtracking**. A room can span several screens. Rooms share no space, so the node graph is the right model and this workbench is the right tool.
- **Not requirements:** planarity, fitting a screen grid, at most 4 exits. A grid layout (Binding of Isaac style) was built and parked; Jess felt it forced a square peg. It sits in `git stash` as "parked: grid layout (gridEmbed) experiment" (a search that places nodes on cells with corridor filler screens; most-placed-neighbours-first order worked best). Drop it whenever.
- **Real constraints, per room:** door capacity by room size (a check like `degree(Room1) < Room1.maxDoors`), and which wall each door sits on (phase 2: give each link opposite sides, always possible since a wall holds several doors).
- Loops matter because players walk back; keep them deliberate so players do not get lost. Planarity stays useful only as "would a minimap diagram be readable". Talked through: Pokémon following through doors (runtime rule in the game; the grammar can tag links that stop them, e.g. a gate on a rest dead end), and z-height for a minimap (a level change turns a crossing into stairs, a log tunnel or a pier; use it where a biome gives it for free, do not build a system around it).

## Run it

- `start-dev.bat` (repo root) starts the Vite dev server on port 5173 and opens the browser.
- Live mirror: while the dev server runs, the page writes `working/live.grammar.json` (rules, axiom, globals) and `working/live.graph.json` (the graph on screen plus the run's global values). Read these to see Jess's workspace. They are gitignored. A saved copy of the grammar is `working/cyclic-base.grammar.json` (committed this session).
- To answer "why doesn't rule X fire", run the real engine on the mirror. Node 22 runs the engine source directly: a scratch `.ts` script importing `file:///C:/dev/graph-grammar-workbench/packages/graph-grammar/src/index.ts`, run with `node --experimental-strip-types --no-warnings`. `new Engine({...G, config: {...G.config, seed}})`, `e.run(undefined, (r) => ...)` gives `r.ruleId` and `r.createdEdges` per step; `findMatches(rule.id, rule.lhs, e.index, { globals: e.globals })` for matches. Sweeping 1,000 seeds takes seconds and answered most questions this session (firing counts, shortcut counts, corridor sizes, planarity rate).
- React-package modules without React imports (`routes.ts`, `planarity.ts`) also import fine by `file:///` URL. For ones importing `'graph-grammar'`, copy to the scratchpad with that import rewritten (sed) to the engine source URL.
- Do not open the page in a plain fresh browser: it posts a blank grammar over the mirror. If UI must be checked by script, use Playwright with Edge (`channel: 'msedge'`) and block `**/__mirror/**`.
- Jess checks layout and visual changes in the live tab (hot reload). Do not run headless sims or Playwright to tune them; run typecheck and tests, then hand off with the knobs. A refresh of Jess's tab is safe (autosave to localStorage).
- Checks: `npx vitest run` and `npx tsc --noEmit -p .` in `packages/graph-grammar` (153 tests) and `packages/graph-grammar-react` (73 tests); `npx tsc --noEmit -p .` in `apps/web`. The commit hook (lint-staged) runs Prettier and ESLint on staged files; run `npx eslint` on touched files first (it rejects `x ? x : y` and `= undefined` inits).

### Editing traps

- `packages/graph-grammar-react/src/graphRenderer.ts` contains two raw NUL bytes (a template-string separator). The Edit tool and grep treat it as binary. Edit it with a byte-safe script; the session used a small Python helper (old/new pairs from a JSON file, CRLF-preserving, asserts one match each). Check the NUL count is still 2 afterwards.
- Several component files are CRLF. Match on `\n`-normalised text and write CRLF back. Prettier on a single file can turn it LF; git normalises on commit.
- Bash heredocs into Python: escapes like `\n`, `\.` become real characters or warnings. Write code with backslashes via the Write tool, or build strings with `String.fromCharCode(10)`.
- Something in Jess's setup sometimes rewrites non-ASCII in a .tsx file as `\u` escapes after an edit. Keep symbols in JSX as `{'\u2212'}` expressions or plain ASCII.
- Run Prettier on single files, not folders (folders rewrite CRLF in untouched files).
- `python -I` hides user site-packages (NetworkX lives there). Only use `-I` for untrusted downloaded files.

## Current grammar: `cyclic-base` (mirror and `working/cyclic-base.grammar.json`)

| Tier | Rules                                                                                           |
| ---- | ----------------------------------------------------------------------------------------------- |
| 1000 | R0.0 Set Path Globals (rolls `pathLen`, `npathLen`)                                             |
| 999  | R1.1 Grow Path, R1.2 Grow nPath; 998 R1.3 Stop Path → Gym                                       |
| 900  | R2.1a Path Branch, R2.1b nPath Branch (branch gets `rootPos`, `pathORnpath`, `corridorAttempt`) |
| 899  | R2.2 Brick Corridor Start, R2.2a Path Corridor Start, R2.2b nPath Corridor Start                |
| 898  | R2.3 Corridor Growth; 897 R2.4.2a Corridor Cleanup Path                                         |
| 896  | R2.5 Branch Path Jump (on); 895 R2.6 Corridor Jump, R2.6b Skip, R2.6c Cross Path Jump (off)     |

Globals: `pathMin 5`, `pathMax 7`, `npathMinAdj 1`, `npathMaxAdj 2`, `pathLen`/`npathLen` (writable), `pathBranchMax 2`, `npathBranchMax 2`, `branchPercent 0.9`, `maxJumps 1`.

How the corridors work now (Jess's design, verified over 1,000 seeds: every corridor has exactly `corridorLen` Corridor nodes numbered 1 to `corridorLen`, both ends attached, no leftovers, Path the shortest route):

- R2.2a/b pair two branches 2 to 4 apart on the same route. branch1 becomes Corridor Entry (step 1), branch2 Corridor Exit, a new Corridor Tip at step 2 with `corridorLen = randInt(gap + 1, gap * 1.5)`. Entry, Exit and Tip get `entryPos`, `exitPos`, `corridorLen`, `pathORnpath`.
- R2.3 grows a Corridor behind the Tip (`any1 → CorridorTip1`) while `corridorStep < corridorLen`, copying the props.
- R2.4.2a matches Tip, Exit, the Entry (path link Entry → Tip through `Corridor`) and the route node after the Exit (`any1`); relabels Tip and Entry to Corridor, deletes the Exit and links the old Tip to `any1`. That new link is undirected while every other corridor link is directed; Jess was told, not yet changed.
- Jess added shortcut guards: Start and Pre-Gym nodes in the LHS (kept in the RHS) with `dist(Start1, a) + 1 + dist(b, PreGym1) >= dist(Start1, PreGym1)` both ways.

Measured (1,000 seeds each): about 4.2 corridors per map. With the jump rules off, 98% of maps are planar; the misses are three corridors overlapping on the same stretch of route. Earlier this session, with the old unguarded jumps, Path was not the shortest route in 29% of maps (R2.6 Corridor Jump was the main cause).

Known issues still in the grammar:

- R2.5 Branch Path Jump still has a NAC (`branch3`, `branch4`). NACs are global (see traps), so it fires at most once per map. Jess was told to replace it with a check or set max apps 1.
- R2.2 Brick Corridor Start shares tier 899 with R2.2a/b, so it can brick a branch that still had a partner. Suggested: move it below the corridor starts.
- R2.6b's check `dist(Start1, C1) + 1 + dist(C1, PreGym1) >= ...` is always true (triangle inequality); harmless.
- Jess dislikes the jump rules ("it makes it a mess"), maybe keeping the branch one. Ideas given for interest without crossings: dead ends with purpose (trees are always safe), pillars (a new node linked to two linked Corridor nodes), short loops inside one corridor while the nodes between have degree 2, rooms, route tags. Jess floated growing branches as dangling paths and jumping between them on the same route: same structure as corridors; advice was one jump per branch, roots close together, the Start-distance guard.

## Next: rules Jess plans to add

Jess builds them; explain and debug, do not write them.

1. Route tags (`route: gauntlet` / `long`) set while the routes grow.
2. One-way shortcut back from near the Gym, with a check like `dist(near1, far1) >= 4`.
3. Sight line (a `kind: vista` edge) between the routes, capped at 1. Note: the planarity toggle counts every link, so a vista would read as non-planar; offer to let it ignore a link label if that matters.
4. Purpose for dead ends (reward / rest), deeper ones first. A rest dead end could have a link Pokémon cannot follow through.
5. Room size / `maxDoors` props once rooms span several screens.
6. Final renames. Lock and key, and small nested loops, are signature sets.

## How rule text works

- **Checks box** under the LHS and under each NAC (`PatternGraph.checks`): one expression per line, all true. A lone `=` compares here (it does not assign). Each line is tested as soon as every node it names is bound (`checksAt` in match.ts).
- **Changes box** under the RHS (`Rule.script`, `packages/graph-grammar/src/script.ts`): `before:` lines name values read before any change; `on:` lines run top to bottom after the structural rewrite, each seeing the ones above. `=`, `++`, `--`, `+=`, `-=`, `*=`, `/=`, `remove node.key`, globals by bare name (writable only). Kept nodes keep their LHS name even when relabelled.
- Operators: `== != < <= > >=` (chains: `1 < x <= 4`), `+ - * / %`, `and or not` (also `&& || !`), `x in (a, b)`, `//` comments. `true`/`false` are values but do no arithmetic (`true * 5` gives nothing); there is no if/else, so pick between two values with `floor(...)` giving 0 or 1. No XOR: `!=` between booleans, `!a != !b` when a prop may be missing. Functions: `abs floor ceil round min max clamp exists randInt randFloat dist degree counter contains matches`. `dist` is undirected, fewest steps, between matched nodes only.
- Names, conversion, canvas boxes, autocomplete: unchanged from commit 5079461 (see `ruleText.ts`, `EditorCanvas.tsx`, `RuleTextPanel.tsx`).

## Known traps

- **NACs are global.** The engine blocks the rule if the NAC pattern exists anywhere in the map (`nacBlocked` in engine.ts, `hasMatch(nac, index)`); NAC nodes are not tied to LHS nodes, despite the authoring docs saying they share ids. A NAC like "two linked Corridors" blocks forever. Use Checks (`dist(a, b) > 1`, flags) instead. Anchored NACs would be an engine feature (offered, not requested).
- **An empty RHS deletes every matched node**, and so does leaving an LHS node out of the RHS. When adding Start or Pre-Gym to an LHS for a `dist` check, keep it in the RHS.
- A check on a prop that was never set fails (comparison with nothing is false), but `!prop` on a missing prop is true. `a != b` with one side missing counts as different.
- Within a priority tier the engine draws among matching rules by weight; a rule with no "done" flag keeps the tier open until its max apps.
- Grow must add the new node next to the tip it grows from, or a position or countdown stops being true.
- `lt max` caps a count at `max`; `lte max` allows `max + 1`. Two LHS nodes never match the same host node.
- Max apps compares firings so far against the cap; a fractional cap rounds up in effect. Use `floor`. Max apps 0 means unlimited, also from a global that rolled 0.
- A path link is a check only and uses the fewest steps between its ends; give it "Through nodes labelled" when the shortest way could go around another route. Nothing is drawn for it on the RHS.
- A directed pattern link does not match an undirected host link.
- Weights alone cannot give an even length spread. Roll the length into a global. Under `random` strategy, priorities do nothing.
- A Graph view prop edit changes only the live graph. Use "Pin as start" to make it the axiom.

## Fork features (commits)

- 79577d8 globals, live mirror, undirected new edges. 94a9a88 offsets take globals. 46ee961 label pulls. 385de70 max apps from a global. 083d1ff gap bounds, expression rows, movable Inspector. 052a4fe Inspector re-docks per selection.
- 0dc85c5 expressions (`expr.ts`), path links (`PatternEdge.path`, `hostDist`), leftovers panel, docs guides/expressions.
- 5079461 rule text, `degree()`, panels on the canvas move and widen, foldable header.
- 17e3a1c Graph view: node inspector lists props alphabetically; click a node then Ctrl+click another for the shortest route between them (pink) with its step count; **Start to Gym** toolbar toggle (blue route + steps; `routes.ts`, links walked both ways); **even spacing** toolbar toggle (Force layout: every pair pulled to steps × link distance, weighted 1/d², `EVEN_STRENGTH` in `layout/force.ts`, off above 700 nodes). Readout box bottom-left (`GraphRouteReadout.tsx`).
- d3581e0 **planarity** toolbar toggle, "Planarity true/false" in the readout. `planarity.ts` is the left-right planarity test (linear time; ignores direction, repeated links, self-links), checked against NetworkX on 3,000 random graphs with 0 disagreements.

## Open

- Jess has not commented on how even spacing, the route colours or the readout look live.
- Possible next asks that were offered, not requested: highlight the non-planar part (a K5 or K3,3 shape); planarity that ignores a link label (vistas); anchored NACs; all-routes / forward-only average Start to Gym distance; Start to Gym row in the batch summary.
- `globalRefs.ts`: the **global** chip and Globals panel usage do not read the text boxes yet (`textGlobals` in ruleText.ts is ready for it).
- Link props (edge predicates, edge Set properties) still live in the Inspector.
- The old Set property forms still exist in the engine for unconverted rules and imports.
- Module override rule for globals (first module wins on a name clash). Jess: "deal with that later".
- Phase 2 value pass on finished maps (danger, door sides, minimap positions). Not started.
- PokeSurvivor's `tools/map-graph.js` knows none of the expression, path link or rule text features.
- `working/cyclic-base.before-rule-text.grammar.json` stays untracked on purpose (backup from before conversion).
