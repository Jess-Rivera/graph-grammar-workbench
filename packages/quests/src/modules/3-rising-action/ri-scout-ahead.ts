import { lit } from 'graph-grammar'
import { matchModule } from '../kit.ts'

// SCOUT AHEAD — slip forward unseen to learn the lay of the land. Grounded on the quest's real
// DESTINATION (the journey's `role:route-end` place), so it reads "scout the approach — heading to
// «the Sunken Vault»" rather than a faceless "scout the approach". Marks the place `scouted` (a
// matchable trail; matchModule fires once). Only fires on quests that actually travel — there is a
// real road ahead to scout — which is exactly where reconnoitering means something.
export default matchModule({
  key: 'ri-scout-ahead',
  title: 'Scout ahead',
  stage: 'rising',
  requires: ['Stealth'],
  weight: 1,
  description:
    'Slip forward unseen to learn what waits at the quest’s destination before the party commits to the approach.',
  step: {
    action: 'scout',
    objective: 'scout the approach unseen and learn what lies ahead',
    completion: 'the party knows what waits at the destination',
    interaction: 'stealth',
    check: { skill: 'stealth', difficulty: 'moderate' },
  },
  match: {
    nodes: [
      {
        id: 'dest',
        label: 'Location',
        where: [
          { key: 'role:route-end', op: 'eq', value: true },
          { key: 'scouted', op: 'absent' },
        ],
        set: { scouted: lit(true) },
      },
    ],
  },
  links: [{ to: 'dest', label: 'moves_to' }],
})
