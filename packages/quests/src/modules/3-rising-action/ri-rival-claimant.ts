import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION (contextual) — the rival faction that COVETS the same prize makes
// a move, and a CHOICE of how to answer. Matches the world-seeded `Faction{role:'rival'}` (laid
// by the spine axiom when the world had a rival who targets the quest goal) that has not yet
// stirred, then lays a branch: race them to it (travel), sabotage their effort (stealth), or cut
// a deal (dialogue). Maximally goal-tied — it is literally the rival after the objective. Fires
// only when the world seeded a rival; counts toward the ceiling; the rival stirs at most once.
export default branchMatchModule({
  key: 'ri-rival-claimant',
  title: 'The rival makes a move',
  stage: 'rising',
  weight: 8,
  uncapped: true,
  repeatable: true,
  description:
    'The rival faction that covets the same prize makes its move — and the party CHOOSES: race them, sabotage them, or cut a deal. A maximally goal-tied complication; fires only when the world seeded a rival, which stirs at most once.',
  prompt: 'how to answer the rival’s move on the prize',
  match: {
    nodes: [
      {
        id: 'rival',
        label: 'Faction',
        where: [
          { key: 'role:rival', op: 'eq', value: true },
          { key: 'stirred', op: 'absent' },
        ],
        set: { stirred: lit(true) },
      },
      complicationTally('ceiling'),
    ],
  },
  about: { to: 'rival', label: 'involves' },
  options: [
    {
      step: {
        action: 'race',
        objective: 'race the rival to the prize',
        completion: 'the party gets there first',
        interaction: 'travel',
      },
    },
    {
      step: {
        action: 'sabotage',
        objective: 'sabotage the rival’s effort before they can act',
        completion: 'their move is quietly undone',
        interaction: 'stealth',
      },
    },
    {
      step: {
        action: 'treat',
        objective: 'cut a deal with the rival to stand down',
        completion: 'an accord is struck, for a price',
        interaction: 'dialogue',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('negotiation'), difficulty: lit('hard') }, edge: 'check' },
    },
  ],
})
