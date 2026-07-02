import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-confront-culprit',
  title: 'Confront the culprit',
  requires: ['Speech'],
  description: 'Corner the culprit and force a confession.',
  step: {
    action: 'confront',
    objective: 'corner the culprit and force a confession',
    completion: 'the culprit confesses',
    interaction: 'dialogue',
  },
  target: { label: 'NPC', role: 'culprit' },
})
