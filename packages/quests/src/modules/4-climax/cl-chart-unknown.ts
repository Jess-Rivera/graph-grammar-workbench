import { goalModule } from '../kit.ts'

export default goalModule({
  key: 'cl-chart-unknown',
  title: 'Chart the unknown and recover its secret',
  requires: ['Travel'],
  description:
    'Reach the unknown place, chart it, AND recover what lies within (the goal is "return WITH what lies within" — charting alone left it unfulfilled).',
  step: {
    action: 'chart',
    objective: 'reach the unknown place, chart it, and take up what lies within',
    completion: 'the place is charted and its secret is in hand',
    interaction: 'travel',
  },
  target: { label: 'Location', role: 'discovery' },
  // The unknown place IS the destination — ground the travel there so it reads as a real
  // leg ("reach «the Sunken Vault»"), not a locationless auto-advance.
  movesTo: 'target',
})
