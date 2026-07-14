import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-free-by-stealth',
  title: 'Free the captive unseen',
  requires: ['Stealth'],
  description: 'Slip the captive out without raising the alarm.',
  step: {
    action: 'extract',
    objective: 'slip the captive out unseen',
    completion: 'the captive is spirited away undetected',
    interaction: 'stealth',
    check: { skill: 'stealth', difficulty: 'hard' },
  },
  target: { label: 'NPC', role: 'captive' },
})
