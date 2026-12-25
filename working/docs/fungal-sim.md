# Fungal sim (growth-first step 3), design notes

Parked on 2026-12-25. Commit `ef28eeb` holds the built sim, and its commit body lists the rules it built. The notes below are from before the build, and the built sim differs from them. The maps came out at 50 to 80 rooms against a `roomTarget` of 20 at gym 1, so Jess parked the sim. The web of loops and forks may suit a different style of game.

Talked through with Jess on 2026-12-25. Nothing is built yet. This replaces "grow a blob, keep its edge" as the way growth-first places rooms.

## Where it runs

- On the board from steps 1 and 2 of `generate_growth_first.js`: field-gap Poisson sites, their Voronoi cells, and `pairs` (neighbour cells, thin pairs trimmed).
- One cell per room. Growth moves only along `pairs`.
- Board stays 20x20 for now (126 to 166 cells, 12 to 14 steps across, about 100 cells within 5 steps of the centre). A 50x50 board was tried on paper and dropped: about 800 cells and far too many rooms.
- Sites become a toggleable layer. Rooms go in the graph, drawn above the layers.
- Room targets come from `working/docs/map-timing.md` (route 6 to 10, total 20 to 32 across loop 1).

## Pieces

| Piece          | Meaning                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| Nutrient field | Noise over the board. Each cell gets a whole-number nutrient. Cells lose nutrient as they are eaten. |
| Mother         | A spore cell. A handful land at random. Each starts with its own nutrient pool.                      |
| Tendril        | The chain of cells from a mother out to its tip: `mother - tendril - tendril - tip`.                 |
| Tip            | Only the end cell of a tendril. Only tips feed and grow.                                             |

## One turn (Jess's rules)

0. **Turn order:** mothers act in an order rolled by weight, the weight being the mother's strength.
   - Strength = nutrients sent to the mother last turn + the nutrient in the mother's own cell.
1. **Feed:** each tip takes 1 nutrient from its cell and adds 1 to its mother's pool.
2. **Grow:** the mother spends from her pool to push tips into neighbour cells, best choice first.
   - `growthValue = target cell's nutrient - new cell's distance from mother - C`
   - C = 0 for an empty cell.
   - C = 1 for an occupied cell when the defender's strength is within 2 of the attacker's (also rolls `fuseChance`).
   - C = 1 + X when the defender is stronger by more than 2, where X is how far over 2. A much stronger attacker pays only 1 and takes over.
   - Worked examples: empty cell, nutrient 6, tip 4 from mother: 6 - 5 - 0 = +1. Occupied, defender within 2, tip 3 from mother: 6 - 4 - 1 = +1. Empty, tip 6 from mother: 6 - 7 - 0 = -1.
3. **Borders:** where a tip sits next to another tip:
   - Same mother: one tip joins the other at random, and one tip grows on from there.
   - Different mothers: roll `fuseChance`. On success the two tendrils join and both stop growing. On a fail, the stronger mother rolls `consume` for a free growth.
   - Fusion can happen both when a tip pushes (step 2) and here.
4. **Starve:** a tip on a cell at 0 checks the cell upstream.
   - If upstream has nutrient, the tip lives another turn.
   - If not, the tip dies and the cell before it becomes the tip.

After growth, time passes: branches die off until the room count is near the target. Growth should overshoot the target, and die-off brings it down.

## Rooms and corridors

The mother, and every 2nd cell out from it, is a room. The cells between are corridors. Where two tendrils fuse, the cells on either side can be room + corridor (clean), room + room, or corridor + corridor.

## Facts that follow from the rules

- Strength is mostly tip count, since each live tip sends exactly 1 a turn.
- A tendril stops about 1 step short of the field's top nutrient, because growing is only worth it while nutrient > distance. A top of 9 reaches about 8 steps, a top of 4 about 3.
- Loops on the map = fusions - (colonies - 1). The first fusions between colonies only connect them. Fusions after that make loops.
- Only tip cells deplete, so a dying branch rots back until it reaches a cell that still has nutrient.
- Mothers in a fixed order give the first mother every tie, so the weighted roll each turn matters.

## Open

| Question                 | Options so far                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nutrient field range     | 4 to 9 (sized for 50x50), 3 to 6, 2 to 5. Must be whole numbers. A minimum of 1 keeps every cell passable.                                           |
| Spores per map           | 3, 4, 5                                                                                                                                              |
| Mother's starting pool   | a number                                                                                                                                             |
| Pool cost per cell       | Same as the score (`distance + C`), or flat `1 + C` with distance only ranking choices                                                               |
| `fuseChance`             | 0.3, 0.5, other                                                                                                                                      |
| `consume`                | A chance roll? Does the free growth take the weaker colony's cell? Who is stronger on a tie?                                                         |
| Takeover                 | What happens to the loser's cells cut off from their mother?                                                                                         |
| Die-off rule             | Depleted dead ends rot back (loops survive), and/or cells cut off from their mother die                                                              |
| Room/corridor at fusions | Leave as it falls, only clean fusions, or flip one side to fit                                                                                       |
| Link cap of 6            | Does it limit growth?                                                                                                                                |
| When growth stops        | No mother has a choice worth more than 0 or can pay for one. Time-passes phase stops at the target, when nothing changed this turn, or at `turnMax`. |
| Start, Goal, Gym         | Placed on the grown network, on a loop so routes A and B are separate. Story picks the shape (maze race, gauntlet, web).                             |

## To see it grow

A growth-order layer (cells coloured by the turn they joined) and a `growSteps` setting to stop after N turns. Tune over many seeds against the targets in `map-timing.md`, the way loop-first was checked on 300 seeds.
