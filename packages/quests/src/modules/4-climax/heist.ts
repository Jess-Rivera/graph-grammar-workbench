import { pn, rn, re, emb, rule, lit } from 'graph-grammar'
import { beatLayer, type BeatDescriptor } from '../kit.ts'

// ============================================================================
// HEIST CLIMAX — stealth-or-loud, WITH a real failure condition.
//
// The old heist climax (cl-crack-vault / cl-grab-and-run) just succeeded; there was
// no role for a stealth FAILURE. This replaces it with a branch at the climax that
// CONSUMES the climax slot (so a goal still always fires) and offers:
//   • careful stealth      → success: the prize is lifted clean (rejoins the spine).
//   • a rushed grab        → can FAIL: trip the alarm and get CAUGHT (a Fail terminal).
//   • go loud (gated)      → success by FORCE, but triggers a `gone-loud` consequence
//                            (a falling pursuit complication — see co-gone-loud).
//
// Whether going loud is even on the table is rolled per quest at worldgen
// (binding.loudAllowed ~50%), seeded as a `Prerequisite{role:'loud-allowed'}`:
//   • marker present → the STEALTH-OR-LOUD variant (force option available).
//   • marker absent  → a STEALTH-ONLY job: only stealth, and blowing it means capture.
// The two variants are mutually exclusive (require vs NAC on the marker), so exactly
// one consumes the climax slot.
// ============================================================================

const step = (id: string, action: string, objective: string, completion: string, interaction: string) =>
  rn(id, 'Step', {
    setProps: {
      action: lit(action),
      objective: lit(objective),
      completion: lit(completion),
      interaction: lit(interaction),
      stage: lit('climax'),
    },
  })

const LOUD_MARK = (pred: boolean) => ({
  nodes: [pn('x', 'Prerequisite', { predicates: [{ key: 'role:loud-allowed', op: 'eq' as const, value: true }] })],
  edges: [],
})

function heistClimax(loud: boolean) {
  const lhsNodes = [
    pn('slot', 'ClimaxSlot'),
    pn('target', 'Item', {
      predicates: [
        { key: 'role:prize', op: 'eq', value: true },
        { key: 'resolved', op: 'absent' },
      ],
    }),
    ...(loud
      ? [pn('loud', 'Prerequisite', { predicates: [{ key: 'role:loud-allowed', op: 'eq', value: true }] })]
      : []),
  ]
  const nodes = [
    rn('target', 'Item', { mapFrom: 'target', setProps: { resolved: lit(true) } }),
    rn('c', 'Choice', { setProps: { name: lit('how to take the prize'), stage: lit('climax'), branch: lit('heist') } }),
    step(
      'careful',
      'crack',
      'crack the vault patient and clean and slip the prize out unseen',
      'the prize is lifted, no alarm raised',
      'stealth',
    ),
    step(
      'rush',
      'snatch',
      'snatch the prize fast and gamble the alarm holds',
      'the grab is made in a heartbeat — if the alarm held',
      'acquisition',
    ),
    rn('caught', 'Fail', {
      setProps: {
        mode: lit('alarm'),
        reason: lit('the alarm tripped mid-grab and the vault sealed with the party still inside'),
        outcome: lit('failed'),
      },
    }),
    step(
      'take',
      'secure',
      'get the prize and the party clear of the vault',
      'the prize is in hand and the way out beckons',
      'system',
    ),
    ...(loud
      ? [
          // Going loud SUCCEEDS, but the complication is built into the path (guaranteed, and
          // it renders): the alarm rouses a high-threat foe and brings the whole city down —
          // so the loud route trades stealth for a running fight on the way out.
          step(
            'loud',
            'go-loud',
            'abandon stealth, blow the vault, and shoot your way to the prize through the roused watch',
            'the prize is seized in a storm of noise — but the whole watch is up',
            'combat',
          ),
          rn('watch', 'Foe', {
            setProps: {
              role: lit('roused-watch'),
              'role:roused-watch': lit(true),
              name: lit('the roused city watch'),
              threat: lit('high'),
            },
          }),
          rn('roused', 'Consequence', {
            setProps: {
              role: lit('gone-loud'),
              'role:gone-loud': lit(true),
              name: lit('the alarm has the whole city hunting the party'),
              severity: lit('grave'),
            },
          }),
          rn('loudFact', 'Prerequisite', { mapFrom: 'loud' }),
        ]
      : []),
  ]
  const edges = [
    re('e_tgt', 'take', 'target', { label: 'targets', directed: true }),
    re('e_chc', 'c', 'careful', { label: 'choice', directed: true }),
    re('e_chr', 'c', 'rush', { label: 'choice', directed: true }),
    re('e_rjc', 'careful', 'take', { label: 'rejoin', directed: true }),
    re('e_fail', 'rush', 'caught', { label: 'fails_to', directed: true }),
    ...(loud
      ? [
          re('e_chl', 'c', 'loud', { label: 'choice', directed: true }),
          re('e_rjl', 'loud', 'take', { label: 'rejoin', directed: true }),
          re('e_watch', 'loud', 'watch', { label: 'targets', directed: true }),
          re('e_loud', 'loud', 'roused', { label: 'triggers', directed: true }),
        ]
      : []),
  ]
  return rule({
    name: `climax · heist (${loud ? 'stealth-or-loud' : 'stealth-only'})`,
    group: 'climax: heist',
    description: loud
      ? 'Take the prize: crack it clean (stealth), gamble a fast grab (can trip the alarm and get caught), or go loud by force (succeeds, but rouses the whole watch).'
      : 'A stealth-only job: take the prize clean, or gamble a fast grab that can trip the alarm and get the party caught — there is no fighting clear of this one.',
    maxApplications: 1,
    nac: loud ? undefined : [LOUD_MARK(false)],
    lhs: { nodes: lhsNodes, edges: [] },
    rhs: { nodes, edges },
    // Consume the climax slot (sole-consumer): its incoming `then` lands on the choice,
    // its outgoing `then` on the `take` step that secures the prize and continues the spine.
    embedding: [
      emb('slot', 'redirectTo', { targetRhsNodeId: 'c', edgeLabelFilter: 'then', directionFilter: 'incoming' }),
      emb('slot', 'redirectTo', { targetRhsNodeId: 'take', edgeLabelFilter: 'then', directionFilter: 'outgoing' }),
    ],
  })
}

export const modules: BeatDescriptor[] = [
  {
    key: 'cl-heist-stealth-only',
    title: 'Heist climax (stealth-only)',
    requires: ['Stealth'],
    build: () => beatLayer('climax · heist (stealth-only)', [heistClimax(false)]),
  },
  {
    key: 'cl-heist-stealth-or-loud',
    title: 'Heist climax (stealth-or-loud)',
    requires: ['Stealth'],
    build: () => beatLayer('climax · heist (stealth-or-loud)', [heistClimax(true)]),
  },
]
