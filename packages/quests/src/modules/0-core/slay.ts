import { lit } from 'graph-grammar'
import { core } from './core.ts'

export default core({
  key: 'slay',
  title: 'Slay',
  pattern: 'slay',
  target: { label: 'Foe', role: 'quarry', props: { threat: lit('high') } },
  description: 'Slay archetype: hunt down and defeat a dangerous foe.',
})
