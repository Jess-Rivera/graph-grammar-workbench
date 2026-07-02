import { goalModule } from '../kit.ts'

// fetch (Item role:objective) — claim OR wrest
export default goalModule({
  key: 'cl-claim-item',
  title: 'Claim the item',
  requires: ['ItemAcquisition'],
  description: 'Take up the sought item.',
  step: {
    action: 'claim',
    objective: 'take up the sought item',
    completion: 'the item is in hand',
    interaction: 'acquisition',
  },
  target: { label: 'Item', role: 'objective' },
})
