import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-fight-out',
  title: 'Fight your way out',
  requires: ['Combat'],
  description: 'Force the exit past the guards when stealth is no longer an option.',
  step: {
    action: 'fight-out',
    objective: 'force your way out past the guards',
    completion: 'the party breaks free',
    interaction: 'combat',
  },
  target: { label: 'Location', role: 'exit' },
  foe: { role: 'guard', name: 'the guards' },
})
