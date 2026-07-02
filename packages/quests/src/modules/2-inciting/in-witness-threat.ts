import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'in-witness-threat',
  title: 'Witness the threat',
  stage: 'inciting',
  description: 'The party sees the danger first-hand and cannot look away.',
  step: {
    action: 'witness',
    objective: 'witness the threat act in the open',
    completion: 'the danger is undeniable',
    interaction: 'travel',
  },
})
