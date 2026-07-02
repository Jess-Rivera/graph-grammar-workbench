import { pn, rn, re, emb, rule, lit, incProp } from 'graph-grammar'
import { beatLayer, type BeatDescriptor } from '../kit.ts'

// ============================================================================
// COUNTER QUESTS (allegiance flip) — an OPTIONAL, match-gated layer.
//
// When the world offered a COUNTER (a rival faction's patron who'd pay for the
// opposite outcome — see worldgen.counterOffer), the spine axiom seeds an
// NPC{role:counter-giver}. This beat MATCHES that NPC (and the giver) and splices a
// "whose side?" choice into the inciting stage: HONOUR the commission, or TURN COAT
// and take the rival's coin against the one who hired you. The defect path triggers a
// `Consequence{role:betrayal}` — the lasting enmity of the spurned side — so the
// two-sidedness lands as a real, consequential fork rather than flavour. Universal
// (loads for every archetype) but fires ONLY when a counter-giver exists, so it never
// forces a second faction into a quest that has none (escape/survive, etc.).
// ============================================================================

const stage = 'inciting'
const step = (id: string, action: string, objective: string, completion: string, interaction: string) =>
  rn(id, 'Step', {
    setProps: {
      action: lit(action),
      objective: lit(objective),
      completion: lit(completion),
      interaction: lit(interaction),
      stage: lit(stage),
    },
  })

function counterOfferRule() {
  return rule({
    name: 'inciting · counter-offer',
    group: 'counter: offer',
    description:
      'A rival faction’s patron makes a counter-offer: honour the commission you were given, or take their coin to turn the outcome against the one who hired you.',
    weight: 8,
    maxApplications: 1,
    lhs: {
      nodes: [
        pn('slot', 'IncitingSlot'),
        pn('counter', 'NPC', {
          predicates: [
            { key: 'role:counter-giver', op: 'eq', value: true },
            // mutually exclusive with the EARLY-FORK beat (ef-the-other-road): whichever fires first sets
            // `forked` on the counter-giver, so the rival patron drives ONE of the two, never both stacked.
            { key: 'forked', op: 'absent' },
          ],
        }),
        pn('giver', 'NPC', { predicates: [{ key: 'role:giver', op: 'eq', value: true }] }),
      ],
      edges: [],
    },
    rhs: {
      nodes: [
        rn('counter', 'NPC', { mapFrom: 'counter', setProps: { forked: lit(true) } }),
        rn('giver', 'NPC', { mapFrom: 'giver' }),
        rn('c', 'Choice', {
          setProps: {
            name: lit('whose side? — honour your patron, or take the rival’s coin'),
            stage: lit(stage),
            branch: lit('counter'),
          },
        }),
        step(
          'loyal',
          'stay-true',
          'honour the commission you were given and refuse the rival’s coin',
          'the party holds true to its patron',
          'decision',
        ),
        step(
          'defect',
          'turn-coat',
          'take the rival faction’s coin and turn the outcome against the one who hired you',
          'the party throws in with the other side',
          'decision',
        ),
        step('join', 'commit', 'commit to the side the party has chosen', 'the allegiance is set', 'system'),
        rn('betrayal', 'Consequence', {
          setProps: {
            role: lit('betrayal'),
            'role:betrayal': lit(true),
            name: lit('the lasting enmity of the side you spurn'),
            severity: lit('grave'),
          },
        }),
        rn('slot2', 'IncitingSlot', { setProps: { fill: incProp('slot', 'fill', 1) } }),
      ],
      edges: [
        re('e_chl', 'c', 'loyal', { label: 'choice', directed: true }),
        re('e_chd', 'c', 'defect', { label: 'choice', directed: true }),
        re('e_rjl', 'loyal', 'join', { label: 'rejoin', directed: true }),
        re('e_rjd', 'defect', 'join', { label: 'rejoin', directed: true }),
        re('e_lgiver', 'loyal', 'giver', { label: 'involves', directed: true }),
        re('e_dcounter', 'defect', 'counter', { label: 'involves', directed: true }),
        re('e_dbetray', 'defect', 'betrayal', { label: 'triggers', directed: true }),
        re('e_jslot', 'join', 'slot2', { label: 'then', directed: true }),
      ],
    },
    // Splice the choice into the inciting spine: the slot's incoming `then` lands on the
    // Choice, its outgoing `then` on the fresh slot after the join.
    embedding: [
      emb('slot', 'redirectTo', { targetRhsNodeId: 'c', edgeLabelFilter: 'then', directionFilter: 'incoming' }),
      emb('slot', 'redirectTo', { targetRhsNodeId: 'slot2', edgeLabelFilter: 'then', directionFilter: 'outgoing' }),
    ],
  })
}

export const modules: BeatDescriptor[] = [
  {
    key: 'counter-offer',
    title: 'Counter-offer',
    requires: [],
    build: () => beatLayer('counter · offer', [counterOfferRule()]),
  },
]
