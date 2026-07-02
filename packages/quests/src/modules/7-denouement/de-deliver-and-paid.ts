import { beatModule, subSlotLabel } from '../kit.ts'

// DELIVERED AT THE DESTINATION (self-commissioned escort) — END at the journey's destination, where
// the charge (who IS the giver, travelled with you) is handed into the hands that awaited them; no
// return trip. Requires the `pay-at-dest` marker (so it ONLY fires for that case) and moves to the
// route-end place. This is the delivery ACTION; the payout is settled in de-claim-due.
export default beatModule({
  key: 'de-deliver-and-paid',
  title: 'Delivered safe',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'homeward'),
  mandatory: true,
  description:
    'The charge is delivered safe to the destination — the commission ends at the journey’s end, not back home. The payout itself is settled in de-claim-due.',
  step: {
    action: 'deliver',
    objective: 'see the charge safe to the destination and into the hands that awaited them',
    completion: 'the charge is delivered whole, the journey’s purpose met',
    interaction: 'report',
  },
  refs: [
    { label: 'Prerequisite', role: 'pay-at-dest', edge: 'requires' },
    { label: 'Location', role: 'route-end', edge: 'moves_to' },
    { label: 'NPC', role: 'charge', edge: 'involves' },
  ],
})
