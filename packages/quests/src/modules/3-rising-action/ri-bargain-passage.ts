import { rn, re, lit } from 'graph-grammar'
import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'ri-bargain-passage',
  title: 'Bargain passage',
  stage: 'rising',
  requires: ['Speech'],
  weight: 1,
  description: 'Talk past a gatekeeper who would rather refuse. The gatekeeper is an NPC the step involves.',
  step: {
    action: 'bargain',
    objective: 'win passage from whoever holds the way',
    completion: 'passage is granted',
    interaction: 'dialogue',
  },
  nodes: [
    rn('keeper', 'NPC', {
      setProps: { role: lit('gatekeeper'), 'role:gatekeeper': lit(true), name: lit('the one who holds the way') },
    }),
  ],
  edges: [re('inv', 'm', 'keeper', { label: 'involves', directed: true })],
})
