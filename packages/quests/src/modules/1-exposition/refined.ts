import { rn, re, lit } from 'graph-grammar'
import { beatModule, matchModule, subSlotLabel, type BeatDescriptor } from '../kit.ts'

// REFINED EXPOSITION — multi-level exposition for lore-heavy quests (investigate /
// explore), now fully GROUNDED in the real world (no asserted-into-a-vacuum beats):
//   scene → MEET a real resident of the home ground who stands to be caught up in it,
//   lore  → dig up the old history OF THIS PLACE and add it to the world (a trail),
//   wrong → the wrongness is REAL: what the lore turned up does not square with the
//           patron's account, casting doubt on their motive (sets a `suspected` trail
//           on the giver that a later twist can pay off).
// Each addresses its sub-slot via `slotLabel`; unfilled levels collapse. The wrong beat
// matches the lore the lore beat seeded, so the three levels CHAIN: place → its history →
// the history contradicting the patron. Affine to investigate/explore only.
const sub = (s: string) => subSlotLabel('exposition', s)

export const modules: BeatDescriptor[] = [
  // SCENE — meet a real commoner who lives on the home ground (matches only when there
  // ARE ordinary folk there; otherwise the level collapses).
  matchModule({
    key: 'ex-scene',
    title: 'Set the scene',
    stage: 'exposition',
    slotLabel: sub('scene'),
    weight: 5,
    description:
      'Establish the ordinary world by sitting with a real resident of the home ground who stands to be caught up in what is coming.',
    step: {
      action: 'establish',
      objective: 'sit with the folk of the home ground who stand to be caught up in what is coming',
      completion: 'the setting and who will bear the cost have a face',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        { id: 'folk', label: 'NPC', where: [{ key: 'station', op: 'eq', value: 'commoner' }] },
        { id: 'home', label: 'Location', where: [{ key: 'role:home', op: 'eq', value: true }] },
      ],
      edges: [{ from: 'folk', to: 'home', label: 'at' }],
    },
    links: [
      { to: 'folk', label: 'involves' },
      { to: 'home', label: 'at' },
    ],
  }),
  // LORE — grounded in the home ground; ADDS a lore Consequence (the trail the wrong beat
  // and any later lore-weighing module can match).
  beatModule({
    key: 'ex-lore',
    title: 'Old history comes to light',
    stage: 'exposition',
    slotLabel: sub('lore'),
    weight: 5,
    description:
      'A LORE TRIGGER grounded in the home ground: dig up the old history tied to this place and add it to the world (a Consequence{role:lore} the wrong beat matches and later beats can weigh).',
    step: {
      action: 'study',
      objective: 'dig into the old history of this ground that bears on the matter',
      completion: 'a thread of old lore tied to this place comes to light',
      interaction: 'skillcheck',
      check: { skill: 'lore', difficulty: 'moderate' },
    },
    refs: [{ label: 'Location', role: 'home', edge: 'at' }],
    nodes: [
      rn('lore', 'Consequence', {
        setProps: {
          role: lit('lore'),
          'role:lore': lit(true),
          name: lit('old history tied to this ground'),
          severity: lit('telling'),
        },
      }),
    ],
    edges: [re('e_lore', 'm', 'lore', { label: 'triggers', directed: true })],
  }),
  // WRONG — the contradiction is REAL and grounded: the lore (seeded above) does not
  // square with the patron's account, so the patron's motive comes into doubt. Sets
  // `suspected` on the giver — a trail a later "the patron was hiding something" twist reads.
  matchModule({
    key: 'ex-wrong',
    title: 'Something does not add up',
    stage: 'exposition',
    slotLabel: sub('wrong'),
    weight: 5,
    description:
      'The wrongness is grounded: what the lore turned up does not square with what the patron told you — casting their motive in doubt (sets a `suspected` trail on the giver).',
    step: {
      action: 'doubt',
      objective: 'weigh how the old lore fails to square with what the patron told you',
      completion: 'the patron’s account no longer quite holds — something is being kept back',
      interaction: 'skillcheck',
      check: { skill: 'insight', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'lore', label: 'Consequence', where: [{ key: 'role:lore', op: 'eq', value: true }] },
        {
          id: 'giver',
          label: 'NPC',
          where: [{ key: 'role:giver', op: 'eq', value: true }],
          set: { suspected: lit(true) },
        },
      ],
    },
    links: [
      { to: 'lore', label: 'triggers' },
      { to: 'giver', label: 'involves' },
    ],
  }),
]
