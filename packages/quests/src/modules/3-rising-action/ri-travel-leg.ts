import { lit } from 'graph-grammar'
import { matchModule } from '../kit.ts'

// TRAVEL A LEG — GROUNDED movement: walk the next REAL leg of the route the world
// scaffolded through the map (home → … → the target's location), one place at a time,
// rather than a minted "next waypoint". Matches a place the party has reached with a
// `next_leg` to a place it hasn't, marks it reached, and moves there. Repeatable, so it
// walks the whole road; fires only when there IS a road (target elsewhere on the map).
export default matchModule({
  key: 'ri-travel-leg',
  title: 'Travel a leg',
  stage: 'rising',
  requires: ['Travel'],
  weight: 9,
  uncapped: true,
  repeatable: true,
  description:
    'Travel the next real leg of the road toward the target’s location — grounded in the actual map, not a generic waypoint.',
  step: {
    action: 'travel',
    objective: 'press on to the next place on the road to the objective',
    completion: 'the party reaches the next place along the way',
    interaction: 'travel',
  },
  match: {
    nodes: [
      { id: 'here', label: 'Location', where: [{ key: 'reached', op: 'eq', value: true }] },
      { id: 'next', label: 'Location', where: [{ key: 'reached', op: 'absent' }], set: { reached: lit(true) } },
    ],
    edges: [{ from: 'here', to: 'next', label: 'next_leg' }],
  },
  links: [{ to: 'next', label: 'moves_to' }],
})
