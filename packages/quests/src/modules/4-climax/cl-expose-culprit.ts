import { pn } from 'graph-grammar'
import { goalModule } from '../kit.ts'

// investigate (NPC role:culprit) — expose the person behind the wrong. GATED OFF when the wrong is a
// beast/blight (the scene is `combatSource`): you cannot put a man on trial for what a monster did, so
// the combat-kind climax `cl-confront-source` claims the climax slot instead.
export default goalModule({
  key: 'cl-expose-culprit',
  title: 'Expose the culprit',
  requires: ['Investigation'],
  description: 'Lay out the proof and name who is responsible.',
  step: {
    action: 'expose',
    objective: 'present the assembled proof and name the culprit',
    completion: 'the culprit is exposed',
    interaction: 'report',
  },
  target: { label: 'NPC', role: 'culprit' },
  nac: [
    { nodes: [pn('beast', 'Location', { predicates: [{ key: 'combatSource', op: 'eq', value: true }] })], edges: [] },
  ],
})
