import { beatModule, subSlotLabel } from '../kit.ts'

export default beatModule({
  key: 'de-reach-haven',
  title: 'Come through alive',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'homeward'),
  mandatory: true,
  description: 'Survival complete: the party reaches the haven and lives. Ends at safety, NOT back out in the wilds.',
  step: {
    action: 'arrive',
    objective: 'stagger into the haven, alive against the odds',
    completion: 'the party is safe at last; the ordeal is behind them',
    interaction: 'travel',
  },
  refs: [{ label: 'Location', role: 'haven', edge: 'moves_to' }],
})
