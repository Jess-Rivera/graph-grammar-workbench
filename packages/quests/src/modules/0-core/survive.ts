import { core } from './core.ts'

export default core({
  key: 'survive',
  title: 'Survive',
  pattern: 'survive',
  target: { label: 'Location', role: 'haven' },
  description: 'Survival archetype : endure a hostile place and get out alive.',
  // Lean by design: survive is person-vs-NATURE — the threat is the weather/peril itself, carried by
  // the bespoke sv-weather-it / sv-breaking-point beats. A low ceiling keeps it from piling on
  // faction politics, bystander detours, and (worst) a SECOND generic peril-crossing beat that
  // duplicates the ordeal (see registry EXCLUDE[survive]). The endurance should dominate.
  control: { minComplications: 1, maxComplications: 2 },
})
