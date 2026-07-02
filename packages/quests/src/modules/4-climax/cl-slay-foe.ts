import { goalModule } from '../kit.ts'

// slay (Foe role:quarry — only the seeded quarry, never an incidental foe)
export default goalModule({
  key: 'cl-slay-foe',
  title: 'Defeat the foe',
  requires: ['Combat'],
  description: 'Bring down the marked foe in open battle.',
  step: { action: 'slay', objective: 'defeat the marked foe', completion: 'the foe is beaten', interaction: 'combat' },
  target: { label: 'Foe', role: 'quarry' },
})
