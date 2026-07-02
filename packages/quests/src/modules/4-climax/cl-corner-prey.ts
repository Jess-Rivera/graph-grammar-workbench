import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-corner-prey',
  title: 'Corner the quarry',
  requires: ['Combat'],
  description: 'Run down and take the elusive quarry.',
  step: {
    action: 'corner',
    objective: 'run down and take the quarry',
    completion: 'the quarry is taken',
    interaction: 'combat',
  },
  target: { label: 'Foe', role: 'prey' },
})
