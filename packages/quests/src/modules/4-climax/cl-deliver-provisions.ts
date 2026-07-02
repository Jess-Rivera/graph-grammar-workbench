import { goalModule } from '../kit.ts'

// provision (Item role:product) — the deliver-climax. Matches role:'product', which the order only
// gains AFTER the provision-chain has crafted it, so this cannot fire until gather → refine → craft
// has run. Involves the patron who placed the order, so the hand-over names who it is for.
export default goalModule({
  key: 'cl-deliver-provisions',
  title: 'Deliver the provisions',
  requires: ['ItemAcquisition'],
  description: 'Hand the finished, crafted provisions over to the patron who ordered them.',
  step: {
    action: 'deliver',
    objective: 'hand the finished provisions over to the one who ordered them',
    completion: 'the order is filled — the patron’s stores are stocked',
    interaction: 'acquisition',
  },
  target: { label: 'Item', role: 'product' },
  involve: { label: 'NPC', role: 'giver' },
})
