import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-strike-accord',
  title: 'Strike the accord',
  requires: ['Speech'],
  description: 'Win the counterpart over to an accord.',
  step: {
    action: 'negotiate',
    objective: 'strike an accord with the counterpart',
    completion: 'an accord is struck',
    interaction: 'dialogue',
  },
  target: { label: 'NPC', role: 'counterpart' },
})
