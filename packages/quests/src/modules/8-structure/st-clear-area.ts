import { lit, rn, re, incProp } from 'graph-grammar'
import { beatModule, matchModule, type BeatDescriptor } from '../kit.ts'

// CLEAR-THE-AREA — a gameplay objective: a warband holds the ground, and it must be cleared rank by
// rank until it breaks. Rather than rely on the world happening to cluster loose foes (it rarely
// does), this establishes a sized enemy force (`strength`) and then a `repeatable` cull DECREMENTS
// it one rank per beat until it hits zero — a genuine quantified "clear ALL enemies" sweep, the
// combat parallel of the provision gather-count. A final beat fires only once the warband is broken
// (strength ≤ 0), confirming the ground is held. Scoped to the combat archetypes (slay/defend/hunt).
export const modules: BeatDescriptor[] = [
  // ESTABLISH — a warband holds the ground that must be swept clear (a sized force: `strength`).
  beatModule({
    key: 'st-warband',
    title: 'A warband holds the ground',
    stage: 'rising',
    requires: ['Combat'],
    weight: 4,
    description:
      'A whole warband holds the quest’s ground — a sized enemy force that has to be cleared rank by rank before the way is held. Seeds the force the cull then grinds down.',
    step: {
      action: 'engage',
      objective: 'close with the warband holding the ground between you and the objective',
      completion: 'battle is joined — the area must now be swept clear of them',
      interaction: 'combat',
    },
    nodes: [
      rn('band', 'Foe', {
        setProps: {
          role: lit('warband'),
          'role:warband': lit(true),
          name: lit('the warband holding the ground'),
          strength: lit(3),
        },
      }),
    ],
    edges: [re('e_band', 'm', 'band', { label: 'involves', directed: true })],
  }),
  // CULL — break another rank of the warband (repeatable; decrements `strength` until it is broken).
  matchModule({
    key: 'st-cull-area',
    title: 'Clear the area',
    stage: 'rising',
    requires: ['Combat'],
    weight: 6,
    uncapped: true,
    repeatable: true,
    description:
      'Cut down another rank of the warband holding the ground. Repeatable — fires once per rank, decrementing the force until it breaks, so the area is cleared of ALL of them.',
    step: {
      action: 'cull',
      objective: 'cut down another rank of the warband holding the area',
      completion: 'another rank breaks; the ground is a little clearer',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'band',
          label: 'Foe',
          where: [
            { key: 'role:warband', op: 'eq', value: true },
            { key: 'strength', op: 'gte', value: 1 },
          ],
          set: { strength: incProp('band', 'strength', -1) },
        },
      ],
    },
    links: [{ to: 'band', label: 'involves' }],
  }),
  // SECURED — only once the warband is broken (strength ≤ 0): the ground is held.
  matchModule({
    key: 'st-area-secured',
    title: 'The area secured',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    description:
      'With the warband broken, hold the cleared ground. Fires only once the force is spent (strength ≤ 0), so it cannot fire until every rank is down.',
    step: {
      action: 'secure',
      objective: 'break the last of the warband and hold the cleared ground',
      completion: 'the warband is broken — the area is yours',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'band',
          label: 'Foe',
          where: [
            { key: 'role:warband', op: 'eq', value: true },
            { key: 'strength', op: 'lte', value: 0 },
          ],
        },
      ],
    },
    links: [{ to: 'band', label: 'involves' }],
  }),
]
