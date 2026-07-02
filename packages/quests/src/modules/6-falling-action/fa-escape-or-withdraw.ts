import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'fa-escape-or-withdraw',
  title: 'Escape or withdraw',
  stage: 'falling',
  weight: 2,
  description: 'Pull back from the danger zone before it collapses around you.',
  step: {
    action: 'withdraw',
    objective: 'withdraw from the danger before it closes in',
    completion: 'the party is clear of the danger zone',
    interaction: 'travel',
  },
})
