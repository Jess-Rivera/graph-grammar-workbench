import { beatModule, subSlotLabel } from '../kit.ts'

// ONE-WAY JOURNEY homeward (escape / survive) — END at the destination, not back at the
// place fled. Scoped to escape/survive in affinity; de-return-and-reward to every other.
export default beatModule({
  key: 'de-reach-exit',
  title: 'Free at last',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'homeward'),
  mandatory: true,
  description:
    'The escape is complete: the party is beyond the walls and gone. Ends at the way out, NOT back at the place of confinement.',
  step: {
    action: 'vanish',
    objective: 'put the place of confinement behind you for good',
    completion: 'the party is free and clear, the danger at their backs',
    interaction: 'travel',
  },
  refs: [{ label: 'Location', role: 'exit', edge: 'moves_to' }],
})
