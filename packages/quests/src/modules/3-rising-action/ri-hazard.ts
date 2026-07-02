import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION — a real environmental Hazard (a trap / collapse / flooded
// passage the world seeded into the target's depths), and a CHOICE of how to get past it.
// Matches a not-yet-braved `Hazard` node, then lays a branch: brave it head-on (a hard
// athletics check), neutralise it first (a survival check), or lose time going around (travel).
// Grounds a complication on the world's dungeon hazards (otherwise unused by the rising layer);
// counts toward the ceiling; each hazard braved at most once.
export default branchMatchModule({
  key: 'ri-hazard',
  title: 'A deadly hazard',
  stage: 'rising',
  weight: 7,
  uncapped: true,
  repeatable: true,
  description:
    'A real environmental hazard in the way — and the party CHOOSES how to get past: brave it, neutralise it, or go around. A grounded branching complication on the world’s hazards; each braved at most once.',
  prompt: 'how to get past the deadly hazard',
  match: {
    nodes: [
      { id: 'hz', label: 'Hazard', where: [{ key: 'braved', op: 'absent' }], set: { braved: lit(true) } },
      // the room it guards, WITHIN a dungeon that is one of the quest's own places — so the
      // hazard is in the quest's target depths, not a trap in some unrelated far-off ruin.
      { id: 'hroom', label: 'Location', where: [] },
      { id: 'hdun', label: 'Location', where: [{ key: 'questSite', op: 'eq', value: true }] },
      complicationTally('ceiling'),
    ],
    edges: [
      { from: 'hz', to: 'hroom', label: 'guards' },
      { from: 'hroom', to: 'hdun', label: 'within' },
    ],
  },
  about: { to: 'hz', label: 'involves' },
  options: [
    {
      step: {
        action: 'brave',
        objective: 'brave the hazard head-on',
        completion: 'the party comes through it, shaken but whole',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('athletics'), difficulty: lit('hard') }, edge: 'check' },
    },
    {
      step: {
        action: 'neutralise',
        objective: 'neutralise the hazard before crossing',
        completion: 'the danger is defused and the way made safe',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('survival'), difficulty: lit('moderate') }, edge: 'check' },
    },
    {
      step: {
        action: 'go around',
        objective: 'lose time finding a way around the hazard',
        completion: 'the long way costs hours but spares the danger',
        interaction: 'travel',
      },
    },
  ],
})
