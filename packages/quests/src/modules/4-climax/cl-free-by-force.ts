import { goalModule } from '../kit.ts'

// rescue (NPC role:captive) — force OR stealth
export default goalModule({
  key: 'cl-free-by-force',
  title: 'Free the captive by force',
  requires: ['Combat'],
  description: 'Overpower the captors and free the captive.',
  step: {
    action: 'free',
    objective: 'overpower the captors and free the captive',
    completion: 'the captive is freed',
    interaction: 'combat',
  },
  target: { label: 'NPC', role: 'captive' },
  foe: { role: 'captor', name: 'the captors' },
})
