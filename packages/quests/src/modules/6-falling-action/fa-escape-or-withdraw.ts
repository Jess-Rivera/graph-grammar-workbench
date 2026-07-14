import { matchModule } from '../kit.ts'

// Pull back from the danger zone before it collapses — GROUNDED on a real place to fall
// back to (the quest's home / staging ground, always seeded), so the withdrawal reads as a
// leg you actually walk ("withdraw to «Harrowfast»") rather than a locationless auto-advance.
export default matchModule({
  key: 'fa-escape-or-withdraw',
  title: 'Escape or withdraw',
  stage: 'falling',
  weight: 2,
  uncapped: true,
  description: 'Pull back from the danger zone to safe ground before it collapses around you.',
  step: {
    action: 'withdraw',
    objective: 'withdraw from the danger to safe ground before it closes in',
    completion: 'the party is clear of the danger zone',
    interaction: 'travel',
  },
  match: {
    nodes: [{ id: 'safe', label: 'Location', where: [{ key: 'role:home', op: 'eq', value: true }] }],
  },
  links: [{ to: 'safe', label: 'moves_to' }],
})
