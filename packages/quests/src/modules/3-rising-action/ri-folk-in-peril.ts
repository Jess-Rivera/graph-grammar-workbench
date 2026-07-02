import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION (moral) — real folk in danger on the path, and a CHOICE that
// costs the party something. Matches an un-roled `NPC` the world marked unsafe (`safety` low) at
// one of the quest's own places, then lays a branch: stop to help them (costs time, a dialogue),
// press on and leave them to it (a hard call), or turn their plight to the quest's advantage (a
// colder skillcheck). The `safety`/`desire` props let the story say WHO is at risk and why. A
// non-combat, value-laden complication; counts toward the ceiling; each figure helped once.
export default branchMatchModule({
  key: 'ri-folk-in-peril',
  title: 'Folk in peril',
  stage: 'rising',
  weight: 6,
  uncapped: true,
  // ONCE per quest — a second identical "folk in danger" choice block reads as repetition (the
  // judge's main excitement penalty). The complication floor fills with VARIED types instead.
  repeatable: false,
  description:
    'Real folk in danger on the path — and the party CHOOSES: stop to help (at a cost), press on and leave them, or turn their plight to advantage. A grounded moral complication; each figure dealt with at most once.',
  prompt: 'what to do about the folk caught in danger here',
  match: {
    nodes: [
      {
        id: 'folk',
        label: 'NPC',
        where: [
          { key: 'safety', op: 'lte', value: 35 },
          { key: 'role', op: 'absent' },
          { key: 'entangled', op: 'absent' },
        ],
        set: { entangled: lit(true) },
      },
      { id: 'ploc', label: 'Location', where: [{ key: 'questSite', op: 'eq', value: true }] },
      complicationTally('ceiling'),
    ],
    edges: [{ from: 'folk', to: 'ploc', label: 'at' }],
  },
  about: { to: 'folk', label: 'involves' },
  options: [
    {
      step: {
        action: 'help',
        objective: 'stop to get the imperilled folk to safety',
        completion: 'they are out of danger, though time is lost',
        interaction: 'dialogue',
      },
    },
    {
      step: {
        action: 'press on',
        objective: 'make the hard call and leave them to their fate',
        completion: 'the party presses on, the cost on their conscience',
        interaction: 'decision',
      },
    },
    {
      step: {
        action: 'exploit',
        objective: 'turn their plight to the quest’s advantage',
        completion: 'their need is spent for the mission’s sake',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('persuasion'), difficulty: lit('moderate') }, edge: 'check' },
    },
  ],
})
