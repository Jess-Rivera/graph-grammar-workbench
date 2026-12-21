# Design notes: object placement pass

Written 2026-12-21 (session 12 follow-up). Design only, nothing built yet. `working/populate.js` has no object code.

## What an object is

- A non-terminal symbol (NTS) in BorisTheBrave's sense: an abstract thing placed in a room that a later pass resolves into something concrete. Example: a placed `key` later becomes a physical key, or a poison-resistance potion, and the matching `lock` becomes a door, or a door opened by killing a guarded elite.
- Objects are not the room's role. A room keeps `roomType`, `roleKind`, `kindVariant` (default `wildPokemon`). An object is a separate prop on the node.
- Props on the node for now. One object per room for now (stacking is a later topic).
- Objects are placed independently of story. Story is only consulted for validity in small cases (for example, is Lock and Key mandatory or a chance on this map).
- Biomes are handled by the map gym for the game, so they are out of scope here. Shops are nodes added later, not objects.

## Object pool

Paired (one needs the other, share a pair id because a map can hold more than one pair):

- Lock and Key. Progress toward Goal. The key must be reachable without passing its own lock. Both are abstract: the key is any physical item the player gets, the lock is any progress gate.
- Switch and Gate. A switch in one room opens a barrier elsewhere.
- Lever(s) and Bridges. A bridge needs one lever, or two for a split bridge. On a split bridge each lever serves one half, and the halves are arcs A and B (see `arcOf` in populate.js), one lever per arc.
- Big Key and Big Chest. Loot only. Does not gate progress.

Standalone, free (any empty room):

- Chests (small).
- Chest Keys. Generic: any small key opens any small chest, no pair id. Also come from in-run shops, so keys in rooms need not match chests.
- Berry Trees.

Standalone, constrained (needs a valid room, found by search):

- In-Room Cliff. A room trait that also changes how the room plays. The room has an upper side and a lower side. The player can drop from upper to lower but cannot climb back. Doors: one or more on each side, counts vary. Rule: every lower door must have a route back to an upper door through any N other rooms, never through the cliff room itself. So the room must sit on a loop of any size (not only four rooms). The room only records that it has a cliff. A later step decides which doors are upper and lower.

Placeholder:

- Meowth/Goldengo. Needs a code change to their behaviours, so just a name for now.

## The pass

All object rolls use only empty path cells (nodes with a `side`). No base cells, no Start, no Goal. Every roll is a chance, then a weighted pick, like the upgrade pass. No weighted table carries a "nothing" entry.

1. Map-level rolls, first, so they get first pick of rooms:
   1. Paired object: one chance for the map. On success, roll which pair, then place it smartly. At most one extra pair this way.
   2. Constrained standalone objects: each has its own chance. On success, search for a valid room. If no valid room exists, the map gets none of that object, no retry.
2. Per-room roll for free standalone objects, on the rooms still empty after step 1. Chance, then weighted type.

Step 0, parked: story-mandated objects (for example a story that requires Lock and Key). For now stories do not mandate objects. Revisit with the story props topic below.

## Open items

- "Place smartly" per pair: key before lock along the route, the key reachable without the lock, levers on the right bridge halves, big chest and big key anywhere reachable. Design one pair at a time, starting with Lock and Key.
- Story props on nodes: enforce story-specific props (redHerringBoss, oneWayShortcut, extremeDanger and others). A separate topic from objects.
- Counts per object per map (more than one Lock and Key pair can exist). Tuning numbers, decide per object when its placement rule is designed.
- Prop shape. Likely `object` (the name) plus a pair id on paired objects, plus which bridge half on levers. Not decided.
- Chances and weights are all undecided.
- Cliff check needs a route search that skips a given node. The `path` helper in populate.js cannot do that yet.
- Stacking (more than one object per room) is later.
