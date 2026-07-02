import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-wrest-item',
  title: 'Wrest the item away',
  requires: ['Combat'],
  description: 'Fight past the item’s guardian and take it.',
  step: {
    action: 'wrest',
    objective: 'fight past the item’s guardian and seize it',
    completion: 'the item is wrested free',
    interaction: 'combat',
  },
  target: { label: 'Item', role: 'objective' },
  foe: { role: 'guardian', name: 'the item’s guardian' },
})
