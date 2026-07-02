import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally } from '../kit.ts'

// GROUNDED BRANCH COMPLICATION — a sealed place on the path to the goal, and a CHOICE of how
// to get through. Matches a `questSite` Location the world made hard to pass (`access` is not
// `open` — guarded / locked / hidden) that has not yet been forced, then lays a branch: break
// through by main strength, pick / bypass the lock by craft (a skillcheck), or slip through
// unseen (stealth) — all rejoining the spine. Grounded and goal-relevant (the way you must get
// past to reach the goal); adds agency + variety; counts toward the floor; each way once.
export default branchMatchModule({
  key: 'ri-sealed-way',
  title: 'A sealed way to get past',
  stage: 'rising',
  weight: 7,
  uncapped: true,
  repeatable: true,
  description:
    'A real guarded / locked / hidden place on the path blocks progress — and the party CHOOSES how to get through: force it, pick or bypass it, or slip past unseen. A grounded branching complication that counts toward the floor; each sealed way is handled at most once.',
  prompt: 'how to get past the sealed way',
  match: {
    nodes: [
      // a sealed place on the path AHEAD (destination / a route stop) — the way you must get
      // through to reach the goal. NOT the home (`role neq 'home'`): sealing the base you set
      // out FROM reads as a non-sequitur.
      {
        id: 'way',
        label: 'Location',
        where: [
          { key: 'questSite', op: 'eq', value: true },
          { key: 'role:home', op: 'absent' },
          { key: 'access', op: 'exists' },
          { key: 'access', op: 'neq', value: 'open' },
          { key: 'blocked', op: 'absent' },
        ],
        set: { blocked: lit(true) },
      },
      complicationTally('ceiling'),
    ],
  },
  about: { to: 'way', label: 'at' },
  options: [
    {
      step: {
        action: 'force',
        objective: 'break through the sealed way by main strength',
        completion: 'the way is broken open',
        interaction: 'combat',
      },
    },
    {
      step: {
        action: 'bypass',
        objective: 'pick or bypass what seals the way',
        completion: 'the lock yields to craft and the way opens',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('larceny'), difficulty: lit('moderate') }, edge: 'check' },
    },
    {
      step: {
        action: 'slip',
        objective: 'find a hidden way through unseen',
        completion: 'the party slips through unnoticed',
        interaction: 'stealth',
      },
    },
  ],
})
