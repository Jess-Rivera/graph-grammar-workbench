import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'fa-loose-ends',
  title: 'Loose ends',
  stage: 'falling',
  weight: 2,
  description: 'Settle a lingering question left open by the climax.',
  step: {
    action: 'settle',
    objective: 'settle a question the climax left open',
    completion: 'the loose end is tied off',
    interaction: 'dialogue',
  },
})
