import { goalModule } from '../kit.ts'

// escape (Location role:exit) — stealth OR force
export default goalModule({
  key: 'cl-break-out',
  title: 'Break out unseen',
  requires: ['Stealth'],
  description: 'Slip past the last barrier to freedom.',
  step: {
    action: 'break-out',
    objective: 'slip past the last barrier to the way out',
    completion: 'the party is through and away',
    interaction: 'stealth',
    check: { skill: 'stealth', difficulty: 'hard' },
  },
  target: { label: 'Location', role: 'exit' },
})
