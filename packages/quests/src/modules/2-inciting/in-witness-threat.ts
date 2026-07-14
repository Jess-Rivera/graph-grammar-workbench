import { matchModule } from '../kit.ts'

// The party sees the danger first-hand and cannot look away — GROUNDED at a real quest
// place (a site on the path to the goal), so witnessing the threat is a leg you go to and
// see ("witness the threat at «the Blighted Fen»"), not a locationless auto-advance.
export default matchModule({
  key: 'in-witness-threat',
  title: 'Witness the threat',
  stage: 'inciting',
  description: 'The party goes to where the danger is and sees it act first-hand, and cannot look away.',
  step: {
    action: 'witness',
    objective: 'go to where the threat acts and witness it in the open',
    completion: 'the danger is undeniable',
    interaction: 'travel',
  },
  match: {
    nodes: [{ id: 'site', label: 'Location', where: [{ key: 'questSite', op: 'eq', value: true }] }],
  },
  links: [{ to: 'site', label: 'moves_to' }],
})
