import { goalModule } from '../kit.ts'

// SURVIVE climax — outlast the hostile region and reach safety. The threat is concrete: the goal
// `involves` the home region (the deadly country you set out from), which worldgen gave a specific
// `peril` (a storm / killing cold / flood / …, surfaced by reify). So the climax reads "outlast the
// ordeal of <the Ashfell wastes, beset by the killing ash-storms> and reach <the haven>" — it names
// WHAT is being endured and WHERE the danger comes from, instead of a bare "endure long enough".
export default goalModule({
  key: 'cl-endure-ordeal',
  title: 'Endure to safety',
  requires: ['Survival'],
  description: 'Outlast the deadly region you crossed and reach the way to safety.',
  step: {
    action: 'endure',
    objective: 'outlast the ordeal of the deadly region long enough to reach the way to safety',
    completion: 'the region is survived and the party reaches safety',
    interaction: 'wait',
    // Enduring is the play: outlasting the region rolls the party's stamina.
    check: { skill: 'endurance', difficulty: 'hard' },
  },
  target: { label: 'Location', role: 'haven' },
  // the deadly home region (with its named peril) is the threat being endured.
  involve: { label: 'Location', role: 'home' },
})
