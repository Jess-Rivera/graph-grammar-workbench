import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'fa-immediate-aftermath',
  title: 'Immediate aftermath',
  stage: 'falling',
  weight: 3,
  description: 'Take stock in the quiet right after the decisive moment.',
  step: {
    action: 'regroup',
    objective: 'take stock and tend to the wounded in the aftermath',
    completion: 'the party catches its breath',
    interaction: 'report',
  },
})
