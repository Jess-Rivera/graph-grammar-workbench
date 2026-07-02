import { pn } from 'graph-grammar'
import { matchModule, roleProps, hasRole, STAGE_SLOT } from '../kit.ts'

// A RELUCTANT HAND — the fallback when no ally was gathered organically (ri-gather-allies did not
// fire). Rather than conjuring a faceless bystander, MATCH a real world commoner — anyone, however
// unwilling — and press THEM into service (role:forced-contact). Grounded in an actual inhabitant,
// not a mad-libs stranger; the lower bar (no affinity floor) is what makes them the "reluctant" hand
// the organic, on-side ri-gather-allies passed over.
//
// Guards: fires only when (a) no `role:ally` exists anywhere (the organic ally never appeared) and
// (b) the rising stage has closed (its RisingSlot is gone), so ri-gather-allies has had its chance
// first — otherwise this could press a stranger a beat before the willing local was about to step up.
export default matchModule({
  key: 'st-forced-contact',
  title: 'A reluctant hand',
  stage: 'falling',
  requires: ['Dialogue'],
  description:
    'No ally was gathered earlier, so a real but unwilling world NPC is pressed into helping at the last moment (role:forced-contact) — emergent, grounded repair of a missing ally.',
  step: {
    action: 'improvise',
    objective: 'press a reluctant local into helping at the last moment',
    completion: 'an unlikely but real hand is found',
    interaction: 'dialogue',
  },
  match: {
    nodes: [
      {
        id: 'hand',
        label: 'NPC',
        where: [
          { key: 'role', op: 'absent' }, // an uninvolved bystander, not a quest principal
          { key: 'station', op: 'eq', value: 'commoner' }, // an ordinary local, not a quest-giving head
        ],
        set: roleProps('forced-contact'),
      },
    ],
    nac: [
      { nodes: [pn('ally', 'NPC', { predicates: [hasRole('ally')] })], edges: [] }, // an ally already exists → no need
      { nodes: [pn('rs', STAGE_SLOT.rising)], edges: [] }, // hold until rising has closed (gather-allies had its turn)
    ],
  },
  links: [{ to: 'hand', label: 'involves' }],
})
