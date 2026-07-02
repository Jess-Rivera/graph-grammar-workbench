import { pn } from 'graph-grammar'
import { matchModule, subSlotLabel } from '../kit.ts'

// A patron primed to BETRAY takes over the settlement (de-patron-betrayal); the quiet coda stands
// aside — facing a grieving household waits when the patron has just sprung an ambush on you.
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

// SETTLEMENT (strongly match-gated) — a death has a HOUSEHOLD. The old version fired on every quest
// with a flat "reflect on what the victory cost", a generic coda with nothing behind it. This one
// fires ONLY when the quest actually left an NPC `dead` — a holder killed under interrogation, a
// charge lost, a death the party allowed — and sends them to where that person lived to face the
// people left grieving. It turns a flat, off-screen failure into one the player must CONFRONT in
// the world: the cost stops being a number and becomes a name, a home, and a household's loss.
// Optional (it sits alongside the reward claim); it simply cannot fire when no one died.
export default matchModule({
  key: 'de-bittersweet-coda',
  title: 'Face the cost',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'settlement'),
  uncapped: true,
  weight: 6,
  description:
    'When the quest left an NPC dead, travel to where they lived and face the household the loss fell on — making an allowed death a failure the player confronts in person, not a line of flavour. Fires only when there is a real death.',
  step: {
    action: 'mourn',
    objective: 'travel to where the fallen lived and face the household your part in their death left behind',
    completion: 'the cost wears a face now — a home, a family, and your hand in their grief',
    interaction: 'dialogue',
  },
  match: {
    nodes: [
      { id: 'fallen', label: 'NPC', where: [{ key: 'dead', op: 'eq', value: true }] },
      { id: 'place', label: 'Location', where: [] },
    ],
    edges: [{ from: 'fallen', to: 'place', label: 'at' }],
    nac: [NOT_BETRAYED],
  },
  links: [
    { to: 'place', label: 'moves_to' },
    { to: 'fallen', label: 'involves' },
  ],
})
