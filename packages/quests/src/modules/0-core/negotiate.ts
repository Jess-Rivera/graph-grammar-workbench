import { core } from './core.ts'

export default core({
  key: 'negotiate',
  title: 'Negotiate',
  pattern: 'negotiate',
  target: { label: 'NPC', role: 'counterpart' },
  description: 'Diplomacy archetype: reach an accord across a difficult divide.',
  // A parley, not a road of fights — keep the complication floor LOW so the quest stays a coherent
  // diplomatic throughline (the ng- beats carry the drama) rather than piling on roadside setbacks.
  control: { minComplications: 1, maxComplications: 2 },
})
