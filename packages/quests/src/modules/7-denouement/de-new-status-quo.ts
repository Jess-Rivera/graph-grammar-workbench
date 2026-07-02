import { pn } from 'graph-grammar'
import { matchModule, subSlotLabel } from '../kit.ts'

// A patron primed to BETRAY takes over the whole settlement (de-patron-betrayal), so the quiet codas
// stand aside — a betrayed hand-over is no time to survey the shifted balance.
const NOT_BETRAYED = {
  nodes: [
    pn('betrayer', 'NPC', {
      predicates: [
        { key: 'role:giver', op: 'eq' as const, value: true },
        { key: 'willBetray', op: 'eq' as const, value: true },
      ],
    }),
  ],
  edges: [],
}

// SETTLEMENT (strongly match-gated) — the world does not snap back. The old version fired on every
// quest with a generic "see how the world has settled". This one fires ONLY when the quest GENUINELY
// shifted the balance — a faction the party `stirred` against themselves (ri-faction-move) — and
// goes to see how that bloc has hardened now the deed is done. Witnessing a change in the world is
// fine; it just must be a REAL change, named: it surfaces the specific faction whose stance the
// quest altered, so "a new normal" reads as a concrete, earned shift rather than empty aftermath.
// Optional (it sits alongside the reward claim); it cannot fire when nothing was actually stirred.
export default matchModule({
  key: 'de-new-status-quo',
  title: 'The shifted balance',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'settlement'),
  uncapped: true,
  weight: 4,
  description:
    'When the quest stirred a faction against the party, go to see how that bloc has hardened now the deed is done — a witnessed, named shift in the balance of power. Fires only when a faction was actually stirred.',
  step: {
    action: 'survey',
    objective: 'go to see how the balance has shifted now that this bloc has been stirred against you',
    completion: 'the new lay of the land is plain — and it remembers what you did',
    interaction: 'report',
  },
  match: {
    nodes: [{ id: 'bloc', label: 'Faction', where: [{ key: 'stirred', op: 'eq', value: true }] }],
    nac: [NOT_BETRAYED],
  },
  links: [{ to: 'bloc', label: 'involves' }],
})
