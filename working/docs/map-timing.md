# Map timing (2026-12-25)

What the growth-first generator is sized against. Decided with Jess on 2026-12-25.

## Decided

- The game moves to a slower roguelike pace, not survivor pace. For comparison, a Slay the Spire run takes 45 to 90 min.
- Loop 1 takes about 60 min for the maps of gyms 1 to 8. The Elite Four map is not part of the 60 min.
- Map time rises in equal steps from 6.0 min at gym 1 to 9.0 min at gym 8, about 0.43 min a step. Map time includes the gym fight.
- In loop 1 the gym fight takes about 1 min.
- Loop 2 and on have no time target. Their maps take longer than loop 1's.
- A run can save between loops, never between maps. Loop 1 is one sitting.

## Open

- How long the Elite Four map takes.
- Room targets. First estimate, from guessed room times (15 s to cross a room without fighting, 30 s for a mixed player, 45 s to clear it):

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

- Time real rooms on PokeSurvivor's `dev.html` before these become targets. Every count in the table scales with the room times.

## For the generator

- Scale `routeMin` (6 to 10) and `roomTarget` (20 to 32) from `progress`, the way loop-first scales `distance`.
- The fungal sim grows past `roomTarget`, then die-off brings it down to the target.
