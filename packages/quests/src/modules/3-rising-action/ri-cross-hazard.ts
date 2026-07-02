import { lit } from 'graph-grammar'
import { branchModule } from '../kit.ts'

// Optional pathing: an obstacle the party can pass by skill, by going around,
// or by force — three branches that rejoin. Module requires nothing (a
// non-combat game simply takes the skill or detour path); the combat path is a
// bonus, which is why combat is not in `requires`.
export default branchModule({
  key: 'ri-cross-hazard',
  title: 'Cross a barrier',
  stage: 'rising',
  weight: 1,
  complication: true,
  description:
    'A barrier blocks the way; the party chooses HOW to get past — thread it by skill, lose time on the long way around, or batter through — and the paths rejoin.',
  prompt: 'how to get past what blocks the way',
  obstacle: {
    label: 'Prerequisite',
    props: { kind: lit('obstacle'), name: lit('a barrier across the path') },
    edge: 'requires',
  },
  options: [
    {
      step: {
        action: 'test',
        objective: 'find a clever way through',
        completion: 'the party threads through by wit and nerve',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('athletics'), difficulty: lit('moderate') }, edge: 'check' },
    },
    {
      step: {
        action: 'detour',
        objective: 'lose time taking the long way around',
        completion: 'the party rounds it, hours spent but whole',
        interaction: 'travel',
      },
      aux: {
        label: 'Location',
        props: { name: lit('the long way around'), role: lit('detour'), 'role:detour': lit(true) },
        edge: 'moves_to',
      },
    },
    {
      step: {
        action: 'force',
        objective: 'batter a way through by main strength',
        completion: 'the way is broken open',
        interaction: 'combat',
      },
    },
  ],
})
