import { goalModule } from '../kit.ts'

// defend (Location role:protected)
export default goalModule({
  key: 'cl-hold-the-line',
  title: 'Hold the line',
  requires: ['Combat'],
  description: 'Repel the assault on the threatened place.',
  step: {
    action: 'hold',
    objective: 'repel the assault and hold the position',
    completion: 'the attack is broken',
    interaction: 'combat',
  },
  target: { label: 'Location', role: 'protected' },
  foe: { role: 'attacker', name: 'the attackers' },
})
