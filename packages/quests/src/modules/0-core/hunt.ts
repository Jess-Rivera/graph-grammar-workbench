import { lit } from 'graph-grammar'
import { core } from './core.ts'

export default core({
  key: 'hunt',
  title: 'Hunt',
  pattern: 'hunt',
  target: { label: 'Foe', role: 'prey', props: { threat: lit('high') } },
  description: 'Hunt archetype : track and corner an elusive quarry.',
})
