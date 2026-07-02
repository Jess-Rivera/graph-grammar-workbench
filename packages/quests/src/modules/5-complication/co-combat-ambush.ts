import { rn, re, lit } from 'graph-grammar'
import { complicationModule } from '../kit.ts'

export default complicationModule({
  key: 'co-combat-ambush',
  title: 'Combat ambush',
  requires: ['Combat'],
  attachAs: 'triggers',
  reemit: true,
  description:
    'The beat springs an ambush — a foe falls upon the party mid-action, and the fracas can spill into a further complication (depth-capped).',
  step: {
    action: 'ambush',
    objective: 'fight off the foes who spring the ambush',
    completion: 'the ambushers are beaten back',
    interaction: 'combat',
  },
  nodes: [rn('foe', 'Foe', { setProps: { name: lit('the ambushers'), threat: lit('moderate') } })],
  edges: [re('t', 'm', 'foe', { label: 'targets', directed: true })],
})
