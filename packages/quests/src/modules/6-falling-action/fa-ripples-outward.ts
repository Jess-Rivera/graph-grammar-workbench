import { rn, re, lit } from 'graph-grammar'
import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'fa-ripples-outward',
  title: 'Ripples outward',
  stage: 'falling',
  requires: ['Faction'],
  weight: 2,
  description: 'Word spreads and a faction’s standing shifts in response.',
  step: {
    action: 'reckon',
    objective: 'reckon with how the powers-that-be react',
    completion: 'a faction’s stance has shifted',
    // Off-screen consequence, not a playable objective — auto-advances by design.
    interaction: 'system',
  },
  nodes: [
    rn('cons', 'Consequence', { setProps: { severity: lit('moderate'), name: lit('shifting fortunes') } }),
    rn('fac', 'Faction', { setProps: { name: lit('a watching faction'), stance: lit('changed') } }),
  ],
  edges: [
    re('tr', 'm', 'cons', { label: 'triggers', directed: true }),
    re('af', 'cons', 'fac', { label: 'affects', directed: true }),
  ],
})
