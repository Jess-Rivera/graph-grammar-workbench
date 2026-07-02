import { pn } from 'graph-grammar'
import { beatModule, subSlotLabel } from '../kit.ts'

// HOMEWARD — the mandatory close (exactly one fires per quest; affinity picks which). RETURN to the
// giver at the ORIGIN and deliver the outcome. This is the journey-and-handover ACTION; the actual
// PAYOUT (coin / boon / standing) is the separate settlement beat `de-claim-due`, so the reward is
// structured nodes rather than a bare "reward handed over". NAC'd off when a `pay-at-dest` marker is
// present (a self-commissioned escort, paid at the journey's end) so the destination beat fires
// instead — the two are mutually exclusive.
export default beatModule({
  key: 'de-return-and-reward',
  title: 'Return and report',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'homeward'),
  mandatory: true,
  description:
    'Travel back to the giver and deliver the outcome of the work. Modelled as a move back to the giver’s home location and an interaction with the giver NPC; the payout itself is settled in de-claim-due.',
  step: {
    action: 'report',
    objective: 'travel back to the patron and lay the outcome of the work before them',
    completion: 'the patron has the news and the deed is accounted for',
    interaction: 'report',
  },
  refs: [
    { label: 'Location', role: 'home', edge: 'moves_to' },
    { label: 'NPC', role: 'giver', edge: 'involves' },
  ],
  nac: [
    {
      nodes: [pn('pm', 'Prerequisite', { predicates: [{ key: 'role:pay-at-dest', op: 'eq', value: true }] })],
      edges: [],
    },
  ],
})
