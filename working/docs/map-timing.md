# Map timing (2026-12-25)

What the growth-first generator is sized against. Decided with Jess on 2026-12-25.

## Decided

- The game moves to a slower roguelike pace, not survivor pace. For comparison, a Slay the Spire run takes 45 to 90 min.
- Loop 1 takes about 60 min for the maps of gyms 1 to 8. The Elite Four map is not part of the 60 min.
- Map time rises in equal steps from 6.0 min at gym 1 to 9.0 min at gym 8, about 0.43 min a step. Map time includes the gym fight.
- Only gym 1 and gym 8 set the ramp. The Elite Four map is a special map, so it is not one of the two points.
- The Elite Four map follows the same ramp. One step after gym 8 gives about 9.4 min.
- In loop 1 the gym fight takes about 1 min.
- Loop 2 and on have no time target. Their maps take longer than loop 1's.
- A run can save between loops, never between maps. Loop 1 is one sitting.
- Corridors cost time. Tuning counts a corridor as 0 s until playtesters can time one.

## Player types

| Player  | How they play                                        | Table column      |
| ------- | ---------------------------------------------------- | ----------------- |
| Fighter | Fights as much as possible and goes to find the gym. | Shortest route    |
| Mixed   | Between the fighter and the runner.                  | Mixed player sees |
| Runner  | Fights as little as possible, to see the most rooms. | Total rooms       |

## Open

- How much of the Elite Four map time goes to fights. Map time includes the fight, and the Elite Four map may hold more than one fight.
- Room targets. First estimate, from guessed room times (15 s to cross a room without fighting, 30 s for a mixed player, 45 s to clear it). Corridors count as 0 s:

| Gym | Map | Room time | Shortest route (fighter) | Mixed player sees | Total rooms (runner) |
| --- | --- | --------- | ------------------------ | ----------------- | -------------------- |
| 1   | 6.0 | 5.0       | 6                        | 10                | 20                   |
| 2   | 6.4 | 5.4       | 7                        | 10                | 21                   |
| 3   | 6.9 | 5.9       | 7                        | 11                | 23                   |
| 4   | 7.3 | 6.3       | 8                        | 12                | 25                   |
| 5   | 7.7 | 6.7       | 8                        | 13                | 26                   |
| 6   | 8.1 | 7.1       | 9                        | 14                | 28                   |
| 7   | 8.6 | 7.6       | 10                       | 15                | 30                   |
| 8   | 9.0 | 8.0       | 10                       | 16                | 32                   |

## For playtests

Every count in the table scales with these times. Time real rooms on PokeSurvivor's `dev.html` before the counts become targets.

| Item          | What the table assumes now                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Room paces    | 15 s, 30 s and 45 s are guesses.                                                                                                                                                |
| Corridor time | 0 s. A route of R rooms has about R - 1 corridors, so the true counts are lower, most of all in the runner column. A fighter may also spend longer in a corridor than a runner. |
| Backtracking  | A runner never crosses a room two times. To see every room, a runner must walk back out of each dead end. Loops make the walk back shorter, and dead ends make it longer.       |

## For the generator

- Scale `routeMin` (6 to 10) and `roomTarget` (20 to 32) from `progress`, the way loop-first scales `distance`.
- The fungal sim grows past `roomTarget`, then die-off brings it down to the target.
