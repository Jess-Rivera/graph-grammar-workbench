import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-win-contest',
  title: 'Win the contest',
  requires: ['SkillCheck'],
  description: 'Triumph over the rivals and take the trophy.',
  step: {
    action: 'triumph',
    objective: 'win the contest against the rivals',
    completion: 'the contest is won',
    interaction: 'skillcheck',
    check: { skill: 'valor', difficulty: 'hard' },
  },
  target: { label: 'Item', role: 'trophy' },
})
