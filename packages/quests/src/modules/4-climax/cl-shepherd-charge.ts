import { goalModule } from '../kit.ts'

// escort (NPC role:charge)
export default goalModule({
  key: 'cl-shepherd-charge',
  title: 'Shepherd the charge through',
  requires: ['Escort'],
  description: 'Get the charge through the final danger intact.',
  step: {
    action: 'shepherd',
    objective: 'get the charge safely through the final danger',
    completion: 'the charge survives the worst of it',
    interaction: 'escort',
  },
  target: { label: 'NPC', role: 'charge' },
})
