import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'fa-loose-ends',
  title: 'Loose ends',
  stage: 'falling',
  weight: 2,
  description: 'Settle a lingering question left open by the climax.',
  step: {
    // Tying off a lingering question is a wits call — a check grounds the beat (something to work
    // out and roll) rather than a locationless dialogue with no one to speak to.
    action: 'settle',
    objective: 'settle a question the climax left open',
    completion: 'the loose end is tied off',
    interaction: 'dialogue',
    check: { skill: 'wits', difficulty: 'easy' },
  },
})
