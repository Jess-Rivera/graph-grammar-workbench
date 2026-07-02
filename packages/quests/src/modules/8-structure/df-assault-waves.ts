import { lit, rn, re, incProp } from 'graph-grammar'
import { beatModule, matchModule, type BeatDescriptor } from '../kit.ts'

// DEFEND — hold against the assault WAVE BY WAVE, driving each one back, rather than a single
// "repel the assault" line. The assaulting host comes on in a sized number of `waves`; a repeatable
// beat holds the line against another wave and drives it back (the kill-X-to-push-them-off mechanic,
// as a quantified counter), until the host is spent. Then the climax (cl-hold-the-line) is the last
// stand. Scoped to defend (which is moved OFF the offensive clear-area sweep — holding ground under
// waves is the defensive parallel, not cutting your way through a warband).
export const modules: BeatDescriptor[] = [
  // THE HOST — the assault comes on in waves (a sized force that must be driven back, wave by wave).
  beatModule({
    key: 'df-host',
    title: 'The host comes on',
    stage: 'rising',
    requires: ['Combat'],
    // the assault IS the defend quest — seed the host reliably so every defend holds against waves.
    mandatory: true,
    description:
      'The enemy host throws itself at the position in waves — a sized assault that has to be broken one wave at a time. Seeds the waves the defenders then drive back.',
    step: {
      action: 'brace',
      objective: 'brace the defences as the enemy host forms up to come on in waves',
      completion: 'the first wave is moving — the line must hold and drive each one back',
      interaction: 'combat',
    },
    nodes: [
      rn('host', 'Foe', {
        setProps: { role: lit('assault'), 'role:assault': lit(true), name: lit('the assaulting host'), waves: lit(3) },
      }),
    ],
    edges: [re('e_host', 'm', 'host', { label: 'involves', directed: true })],
  }),
  // HOLD A WAVE — break and drive back another assault wave (repeatable; decrements until spent).
  matchModule({
    key: 'df-hold-wave',
    title: 'Hold against a wave',
    stage: 'rising',
    requires: ['Combat'],
    weight: 6,
    uncapped: true,
    repeatable: true,
    description:
      'Hold the line against another wave of the assault and drive it back — cut down enough of them that the wave breaks. Repeatable; each wave driven back grinds the host down until it is spent.',
    step: {
      action: 'repel-wave',
      objective: 'hold the line against another wave and cut down enough of them to drive it back',
      completion: 'the wave breaks on the defences and falls back, bloodied',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'host',
          label: 'Foe',
          where: [
            { key: 'role:assault', op: 'eq', value: true },
            { key: 'waves', op: 'gte', value: 1 },
          ],
          set: { waves: incProp('host', 'waves', -1) },
        },
      ],
    },
    links: [{ to: 'host', label: 'involves' }],
  }),
  // SPENT — only once the host is broken (waves ≤ 0): the assault has nothing left to throw.
  matchModule({
    key: 'df-host-spent',
    title: 'The assault spends itself',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    description:
      'With its last wave driven back, the host is spent — the assault has nothing left to throw at the line. Fires only once every wave has been broken.',
    step: {
      action: 'rally',
      objective: 'rally the defenders as the broken host pulls back to lick its wounds',
      completion: 'the assault is spent — only the final push remains to be answered',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'host',
          label: 'Foe',
          where: [
            { key: 'role:assault', op: 'eq', value: true },
            { key: 'waves', op: 'lte', value: 0 },
          ],
        },
      ],
    },
    links: [{ to: 'host', label: 'involves' }],
  }),
]
