# Height-cut map flow, design notes

Talked through with Jess on 2026-12-26. Step 4 is built (`working/generate_height_cut.js`). Steps 1 to 3 and 5 are not built yet. Height-cut is the current favourite generator; tune it as the later steps start to use it.

## The flow

```mermaid
flowchart TD
  A["1. Main menu: player picks a region<br/>(Kanto, Johto...)"] --> B["2. Map load: region gives the gym leader<br/>gym leader gives the biome row"]
  B --> C["3. Roll a story<br/>story gives a size mult only"]
  C --> D["4. height_cut builds the board<br/>biome row + progress x story mult"]
  D --> E["5. Story reads the graph<br/>places Start, gym, story pieces<br/>carves the map when it does not fit"]
  E --> F["6. Player starts"]
```

| Step            | In                                     | Out                              | Built?                                    |
| --------------- | -------------------------------------- | -------------------------------- | ----------------------------------------- |
| 1. Region       | Player choice                          | Gym leader order                 | No                                        |
| 2. Gym leader   | Region, which gym this map is          | Biome row (the knobs below)      | No                                        |
| 3. Story roll   | Story table                            | Story, size mult                 | No (loop-first has a story roll)          |
| 4. height_cut   | Biome row, `progress`, size mult, seed | Graph: nodes and labelled links  | Yes, with the knobs as top-level `const`s |
| 5. Story places | Graph only                             | Start, gym, story pieces, carves | No                                        |
| 6. Play         | Finished graph                         |                                  | Game side                                 |

Goal is dropped. It was only there to drive the rule editor.

## Step 2: what a biome row holds

All of these are settings in `generate_height_cut.js` today. A biome row would replace them with a lookup like `BIOMES[biome].heightScale`.

| Group   | Knobs                                                   | Feel it sets                                                              |
| ------- | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| Space   | box size, `gapMin`, `gapMax`                            | Cavernous vs claustrophobic; a wide gap spread mixes chambers and pockets |
| Terrain | `heightScale`, `heightNoiseScale`, `heightNoiseOctaves` | Smooth beach vs broken rock                                               |
| Links   | `slopeLedge`, `slopeCut`, `trimThin`                    | How much of the map is one-way or walled off                              |

- Rooms come out at about `0.7 x box area / gap²`. Seed 1 (10 x 10 box, gap about 1.45) predicts 33 and gives 34.
- The knobs interact: bigger cells mean longer links, so smaller slopes and fewer cliffs from the same terrain. Tune a row as a bundle.
- The cliff share swings from seed to seed (8 to 39% of pairs over 80 seeds at today's settings). Kept on purpose: gentle vs rugged maps.

## Steps 3 and 4: map size

- Size = `progress` growth x story mult. Both stay.
- The mult scales box **area**: half-width = progress half-width x √mult, so room count is about progress count x mult.

## Step 4 to 5 hand-off: the graph

Step 5 sees only the graph. The height field and the workbench layers are views and are not passed on.

| Part          | Holds                                                                         |
| ------------- | ----------------------------------------------------------------------------- |
| Node (`site`) | `gx`, `gy`, `gap`, `height`, `area`, `exits`, `edge`                          |
| `open` link   | Undirected. Walkable both ways                                                |
| `ledge` link  | Directed, high site to low site. Walkable one way                             |
| `cliff` link  | Undirected. Not walkable. Kept so step 5 can see the two sites are neighbours |
| Every link    | `props.slope`                                                                 |

Anything that walks links MUST skip `cliff`. An undirected cliff looks two-way to code that only checks `directed`.

## Step 5: carving

When the map cannot fit the story, the story carves the map. It does not reroll.

| Carve move            | How                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Make a dead end       | Remove links until the node has one                                                                        |
| Make a cliff or ledge | Set the node's `height`, recompute slope to each neighbour, relabel each link by `slopeLedge` / `slopeCut` |

- A carve sets the node's height directly. It does not bump a field.
- After a carve, recheck the moved node's links and that the story piece still holds.
- Islands and ledge traps are step 5's job: place Start and the gym only where the gym is reachable from Start along walkable links.

| Story piece  | Wants                                  | Carve when missing                      |
| ------------ | -------------------------------------- | --------------------------------------- |
| Lock and key | A choke link between Start and the gym | Cut until one link splits them, lock it |
| Secret       | A dead end or a pit under a ledge      | Cut a node down to one link             |
| Route B      | A band of ledges                       | Raise or lower heights along a run      |
| Boss         | A room on the way                      | Placement only                          |

## Open, ask Jess

- `slopeLedge` / `slopeCut`: global (a ledge is the same steepness everywhere) or per biome.
- Which biome set gives the row keys (Biome Set v2 is the latest).
- `boxHalfMax` 11 is still a guess.

## Parked

- Real 3D view with an orbit camera. Nodes already carry `height`, so a viewer could read the graph as it is.
- Canvas draws `open` and `cliff` links the same; the red `cliffs` layer tells them apart.
