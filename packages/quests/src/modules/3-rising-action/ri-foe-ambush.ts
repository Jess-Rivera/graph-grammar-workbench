import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION — hostiles on the path to the goal, and a CHOICE of how to
// handle them. Matches a not-yet-faced world `Foe` at one of the quest's own places, then lays
// a branch: fight through (combat), slip past unseen (stealth), or face them down (a skillcheck)
// — all rejoining the spine. Grounded (a real foe at a goal-relevant place), it adds agency (a
// real decision) and varied interactions, and counts toward the Control floor. Each foe is
// drawn in at most once. No `requires`: the combat path is a bonus, the others keep it usable
// in a non-combat game.
export default branchMatchModule({
  key: 'ri-foe-ambush',
  title: 'Hostiles bar the way',
  stage: 'rising',
  weight: 7,
  uncapped: true,
  repeatable: true,
  description:
    'A real world foe, at a place on the path to the goal, bars the way — and the party CHOOSES how to get past: fight through, slip by, or face them down. A grounded branching complication that counts toward the floor; each foe is drawn in at most once.',
  prompt: 'how to get past the hostiles barring the way',
  match: {
    nodes: [
      { id: 'foe', label: 'Foe', where: [{ key: 'faced', op: 'absent' }], set: { faced: lit(true) } },
      { id: 'floc', label: 'Location', where: [{ key: 'questSite', op: 'eq', value: true }] },
      complicationTally('ceiling'),
    ],
    edges: [{ from: 'foe', to: 'floc', label: 'at' }],
  },
  about: { to: 'foe', label: 'involves' },
  options: [
    {
      step: {
        action: 'fight',
        objective: 'cut through the hostiles barring the way',
        completion: 'the hostiles are beaten back and the way is open',
        interaction: 'combat',
      },
    },
    {
      step: {
        action: 'evade',
        objective: 'slip past the hostiles unseen',
        completion: 'the party steals by without a fight',
        interaction: 'stealth',
      },
    },
    {
      step: {
        action: 'face down',
        objective: 'face the hostiles down and make them stand aside',
        completion: 'cowed or talked round, they give way',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('intimidation'), difficulty: lit('moderate') }, edge: 'check' },
    },
  ],
})
