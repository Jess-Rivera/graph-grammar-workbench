import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION (contextual) — a debt the PATRON owes comes due mid-quest, and a
// CHOICE of how to handle the creditor. Matches a world figure the giver `owes` (an `owes` edge,
// seeded from the world's relationships) who has not yet been dealt with, then lays a branch:
// settle the debt on the patron's behalf (acquisition), dodge the creditor (stealth), or talk
// them into waiting (dialogue). Grounds a complication on the giver's own relationship web
// (otherwise unused); fires only when the patron owes someone; the creditor is dealt with once.
export default branchMatchModule({
  key: 'ri-debt-called',
  title: 'A debt comes due',
  stage: 'rising',
  weight: 8,
  uncapped: true,
  repeatable: true,
  description:
    'A debt the patron owes comes due mid-quest — and the party CHOOSES how to handle the creditor: settle it, dodge them, or talk them into waiting. A grounded relationship complication; fires only when the patron owes someone, dealt with at most once.',
  prompt: 'how to handle the creditor calling in the patron’s debt',
  match: {
    nodes: [
      { id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] },
      {
        id: 'creditor',
        label: 'NPC',
        where: [
          { key: 'role', op: 'absent' },
          { key: 'entangled', op: 'absent' },
        ],
        set: { entangled: lit(true) },
      },
      complicationTally('ceiling'),
    ],
    edges: [{ from: 'giver', to: 'creditor', label: 'owes' }],
  },
  about: { to: 'creditor', label: 'involves' },
  options: [
    {
      step: {
        action: 'settle',
        objective: 'settle the patron’s debt on their behalf',
        completion: 'the debt is cleared, out of your own pocket',
        interaction: 'acquisition',
      },
    },
    {
      step: {
        action: 'dodge',
        objective: 'shake the creditor and press on',
        completion: 'the party gives them the slip',
        interaction: 'stealth',
      },
    },
    {
      step: {
        action: 'parley',
        objective: 'talk the creditor into waiting until the job is done',
        completion: 'they agree to hold off — for now',
        interaction: 'dialogue',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('persuasion'), difficulty: lit('moderate') }, edge: 'check' },
    },
  ],
})
