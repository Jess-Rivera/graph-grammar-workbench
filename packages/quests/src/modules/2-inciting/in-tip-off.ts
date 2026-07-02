import { matchModule } from '../kit.ts'

// A tip-off from a REAL local contact (a commoner who knows the ground), not a
// minted faceless "a contact".
export default matchModule({
  key: 'in-tip-off',
  title: 'A tip-off',
  stage: 'inciting',
  requires: ['Investigation'],
  weight: 2,
  description:
    'A real local — a commoner who knows the lie of the land — passes the party a lead pointing at the trouble.',
  step: {
    action: 'learn',
    objective: 'take a lead on the trouble from a local who knows the lie of the land',
    completion: 'the party has a direction worth following and a name behind it',
    interaction: 'dialogue',
  },
  match: { nodes: [{ id: 'src', label: 'NPC', where: [{ key: 'station', op: 'eq', value: 'commoner' }] }] },
  links: [{ to: 'src', label: 'involves' }],
})
