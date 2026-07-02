import { core } from './core.ts'

export default core({
  key: 'explore',
  title: 'Explore',
  pattern: 'explore',
  target: { label: 'Location', role: 'discovery' },
  description: 'Exploration archetype: chart an unknown, threatening place.',
  refine: { exposition: ['scene', 'lore', 'wrong'] },
  // Lean the body: the throughline is REACH the unknown place → survey it → the revelation (+ the rare
  // deep-stirs thrill). On the mega world the default min3/max6 stacked FOUR-plus "get past X" hazard choices
  // into a 60–80-line sprawl (eval #19 coh 4); cap the obstacle count so a couple of grounded crossings
  // serve the expedition without burying the discovery. (EXCLUDE below cuts the off-theme faction politics.)
  control: { minComplications: 2, maxComplications: 3 },
})
