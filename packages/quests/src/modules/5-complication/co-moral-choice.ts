import { rn, re, lit } from 'graph-grammar'
import { complicationModule } from '../kit.ts'

export default complicationModule({
  key: 'co-moral-choice',
  title: 'Moral choice',
  requires: ['BranchingChoice'],
  attachAs: 'triggers',
  description: 'The beat forces a hard branching choice with no clean answer.',
  step: {
    action: 'choose',
    objective: 'make a hard call with no clean answer',
    completion: 'a side is chosen and lived with',
    interaction: 'decision',
  },
  nodes: [rn('ch', 'Choice', { setProps: { name: lit('a hard choice') } })],
  edges: [re('c', 'm', 'ch', { label: 'choice', directed: true })],
})
