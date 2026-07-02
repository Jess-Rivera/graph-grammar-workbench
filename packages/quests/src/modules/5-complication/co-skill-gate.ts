import { rn, re, lit } from 'graph-grammar'
import { complicationModule } from '../kit.ts'

export default complicationModule({
  key: 'co-skill-gate',
  title: 'Skill gate (Speech)',
  requires: ['Speech'],
  attachAs: 'triggers',
  description: 'A tense exchange gates the beat behind a persuasion check.',
  step: {
    action: 'persuade',
    objective: 'talk past a tense, suspicious obstacle',
    completion: 'the check passes and the way clears',
    interaction: 'skillcheck',
  },
  nodes: [rn('chk', 'SkillCheck', { setProps: { skill: lit('speech'), difficulty: lit('moderate') } })],
  edges: [re('c', 'm', 'chk', { label: 'check', directed: true })],
})
