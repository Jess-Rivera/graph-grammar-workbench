---
title: Rule text
description: The checks and changes boxes under each canvas panel, with node names, before and on.
---

Every panel on the rule canvas has a text box right under it: **Checks** under the LHS and under each NAC, **Changes** under the RHS. The panels hold the shapes: which nodes, which links, what is kept, deleted or made. The boxes hold the logic. They sit on the canvas, so they pan and zoom with the panels, and they grow with every line you add (the NAC row moves down to make room). A panel also widens to fit its longest line: the LHS grows to the left, the RHS and NACs to the right.

Drag a panel's title row (the ⠿ handle) to move the panel and its box together. Double-click the title row to put the panel back. The spot is saved with the rule.

```
LHS checks                                  RHS changes
nPath1.npathBranchCount < npathBranchMax    on:
                                              nPath1.npathBranchCount++
                                              branch1.rootPos = nPath1.npathPos
                                              branch1.pathORnpath = "npath"
```

Max apps, priority, weight and probability stay in the rule header.

## Node names

Every node gets a name: its label plus a number, shown grey under the node on the canvas (`nPath1`, `branch1`). Labels with spaces lose them (`CorridorTransition1`) and the wildcard `*` is `any1`.

- Numbers are never reused in a rule. Delete `nPath1` and the next nPath is `nPath2`, so text that named the old node shows a problem instead of quietly pointing at a new one.
- A name comes from what the node is when the rule finds it. A kept node keeps its left-side name on the right; when the right side relabels it, the names line shows `branchDead1 → Corridor Transition`.
- A node the rule creates is named from its right-side label (`corridorTip1`).
- Names belong to one rule. Labels connect rules; every rule numbers its own nodes.
- You can rename a node in the inspector (`left`, `right`); the text follows. Clear the box to get an automatic name back.

The line above each box lists the names it can use.

## Checks (under the LHS)

One check per line. Every line must be true for the rule to match. Checks read the map as it is.

```
nPath1.npathBranchCount < npathBranchMax
1 < abs(branchDead1.rootPos - branchDead2.rootPos) <= 4
DeadEnd1.kind in ("reward", "shop")
not exists(branchDead1.branchDeadJoined)
```

Each NAC has its own Checks box under it, which can use that NAC's nodes only.

## Changes (under the RHS)

```
before:
  gap = abs(branchDead1.rootPos - branchDead2.rootPos)
on:
  corridorTip1.corridorLeft = randInt(gap + 1, gap * 2)
  nPath1.npathBranchCount++
  pathLen = randInt(pathMin, pathMax)
  remove branchDead1.branchDeadJoined
```

- **`on:`** lines run top to bottom after the rule has placed its nodes and links. Each line sees the lines above it.
- **`before:`** lines only name values, read from the map before the rule changes anything. Use one for a value you need twice, or one dice roll you want to reuse. The names exist only while the rule fires.
- Lines before any header count as `on:`.

You never need `before:` to change something: a change to a kept node gives the same result before or after the rule places its nodes, a deleted node is gone afterwards, and a new node does not exist before.

| Line                                    | Does                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `node.key = value`                      | set a prop                                                                    |
| `node.key++`, `node.key--`              | add or take 1 (a missing prop counts as 0)                                    |
| `node.key += n`, `-=`, `*=`, `/=`       | change by an amount                                                           |
| `remove node.key`                       | delete a prop                                                                 |
| `globalName = value`                    | set a global (only a writable one)                                            |
| `grid(cols, rows, "Label")`             | add cols x rows nodes with gx and gy, each linked to its cardinal neighbours  |
| `grid(xFrom, xTo, yFrom, yTo, "Label")` | the same, with gx from xFrom to xTo and gy from yFrom to yTo (negative works) |

## Writing values

```
==  !=  <  <=  >  >=     compare (chains work: 1 < x <= 4); a lone = also compares in checks
+ - * / %                arithmetic
and  or  not             logic
x in (a, b, c)           x is one of these
"text"  true  false      values
// note                  a comment
```

Functions: `abs floor ceil round min max clamp exists randInt randFloat dist degree counter contains matches`. `dist(a, b)` counts the steps between two nodes through the map. `degree(a)` counts a node's links in the map: in Checks it replaces the old Exact degree field (`degree(branchDead1) == 1`); in `before:` it reads the count before the rule's change, and in `on:` after it.

A missing prop or global gives nothing. Arithmetic with nothing gives nothing, and a comparison with nothing is false.

## Problems

A line with a problem has its number marked; the reason is listed under the box. The rule list shows a **text** chip on any rule with a problem.

## Older rules

Opening a rule moves its older panels into the boxes once: Exact degree, node predicates, relations and conditions become checks; Set properties and Set globals become `on:` lines. Where the old panels read a value from before the rule, the moved line reads it in `before:`, so the rule does the same thing. Link predicates and link Set properties stay in the inspector.
