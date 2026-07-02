import { core } from './core.ts'

export default core({
  key: 'investigate',
  title: 'Investigate',
  pattern: 'investigate',
  target: { label: 'NPC', role: 'culprit' },
  description: 'Investigate archetype: a wrong has been done; gather proof and unmask who is responsible.',
  refine: { exposition: ['scene', 'lore', 'wrong'] },
})
