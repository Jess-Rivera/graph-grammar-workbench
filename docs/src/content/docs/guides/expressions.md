---
title: Expressions and path links
description: Arithmetic over matched nodes and globals, rule conditions, and links that span any number of nodes.
---

Rules now keep their logic in two text boxes; see [Rule text](/guides/rule-text/). This page covers the value boxes that still take `=` expressions (max apps, path link bounds, link predicates) and path links.

Expressions are small formulas over the matched nodes' props and the grammar globals. They sharpen _when_ a rule matches and _what values_ it writes. They cannot loop, branch or read nodes outside the match (apart from `dist`, which counts steps). Values for the whole finished map belong in a later pass, not in rules.

## Where you can type one

| Place                                                                  | How                                                | Can read                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ |
| Any value box (predicate value, relation value, `+` offsets, max apps) | start with `=`, like a spreadsheet: `=pathLen / 2` | globals; a predicate value also reads `this` and the other matched nodes |
| Set properties / Set globals                                           | type **expression** in the property editor         | globals, every matched node, `this` on a kept node                       |
| Conditions                                                             | click empty canvas, then **+ condition**           | globals and every matched node                                           |
| Path link min / max                                                    | value box with `=`                                 | globals                                                                  |

Set properties and Set globals read the values from **before** the rule fired, so one write cannot feed another in the same rule.

## Syntax

```
pathLen              a global (◆pathLen also works)
tip.corridorLeft     prop corridorLeft of the node named tip
this.corridorLeft    prop of the node the box belongs to
+ - * / %            arithmetic
< <= > >= = == !=    comparison
and or not           logic (&& || ! also work)
"text"               a string
```

Functions: `abs`, `floor`, `ceil`, `round`, `min(a, b, ...)`, `max(a, b, ...)`, `clamp(x, lo, hi)`, `exists(node.key)`, `randInt(lo, hi)`, `randFloat(lo, hi)`, `dist(a, b)` and `dist(a, b, "Label")`.

A missing prop, a missing global or a division by zero gives _nothing_ (null). Arithmetic with nothing gives nothing, and a comparison with nothing is false, so a rule whose condition reads a missing prop does not match.

## Naming nodes

Every pattern node can have a **Name in expressions** (node inspector). If you leave it blank, the label works as the name when it is one plain word and no other node in the pattern has that label. Two `branchDead` nodes, a `*` wildcard or a label with spaces (`Corridor Transition`) need a name.

Renaming a node rewrites the expressions that used the old name.

## Conditions

A condition is an expression that must be true for the whole match, checked once every node is bound. Use one to compare two nodes, or a node with itself:

```
prev.corridorStep < tip.corridorLeft
abs(left.rootPos - right.rootPos) <= gapMax
tip.corridorStep >= tip.corridorLeft
```

A predicate value written as an expression does the same job, attached to one node: on `corridorTip`, key `corridorStep`, op `lt`, value `=this.corridorLeft`.

## Path links

Tick **Path link** on a left-side link to mean "these two nodes are joined by any number of nodes". It is a check only: the nodes in between are not matched and not changed, and no edge is created for it on the right side.

- **Min / max steps**: the fewest steps from one end to the other must be in this range. Min defaults to 1, max to no limit.
- **Through nodes labelled**: only count routes whose in-between nodes all have this label (the ends can be anything).
- A directed path link follows link directions; an undirected one goes either way.

The canvas draws a path link dotted, with its range (`⋯ 2..5 steps`).

`dist(a, b)` in an expression gives the same step count as a number, so a condition such as `dist(c, left) < dist(c, right)` asks which end a node is nearer.

## Problems

A box with a problem gets a red outline; hover it for the reason. The rule list shows an **expression** chip on any rule with a broken expression.
