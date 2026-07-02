import { matchModule, type BeatDescriptor } from '../kit.ts'

// GROUNDED EXPOSITION — match-driven beats that frame the quest against the REAL world
// (the actual patron and their desire, the home ground, the faction backdrop) instead of
// a generic "ordinary world". Because they MATCH world nodes the axiom always seeds, the
// opening engages with the specific situation — the reify surfaces the patron's name and
// motivation, the home by name, the faction by name — rather than a placeholder step.
// Higher-weighted than the two generic fallbacks so a quest usually OPENS grounded.
export const modules: BeatDescriptor[] = [
  // The patron's stakes — sit with the one who sent you; their desire IS the framing.
  matchModule({
    key: 'ex-patron-stakes',
    title: 'The patron’s stakes',
    stage: 'exposition',
    weight: 5,
    description:
      'Sit with the patron as they lay out what drives them and what they stand to lose — grounding the quest in their actual motivation.',
    step: {
      action: 'confer',
      objective: 'hear out the patron on what drives them and what they stand to lose if this fails',
      completion: 'why the matter weighs on the one who sent you is plain',
      interaction: 'dialogue',
    },
    match: { nodes: [{ id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] }] },
    links: [{ to: 'giver', label: 'involves' }],
    // The EARLY motive toward the patron — taking the commission for its reward. Paired with the
    // late falling-stage motive (pt-double-cross), the party's stance toward this same patron is
    // shown to EVOLVE: hired hand now, kept faith or betrayer later.
    motivation: { drive: 'to earn the patron’s commission and the reward they promise', toward: 'giver' },
  }),
  // The home ground — call on a REAL LOCAL who lives there and hear what they know, rather than a
  // passive "look around". Grounds the opening in an actual person + the real place; fires only when
  // the home has a resident to call on (so it stops being a generic observe-everything filler).
  matchModule({
    key: 'ex-home-ground',
    title: 'Call on the folk of home',
    stage: 'exposition',
    weight: 2,
    description:
      'Before setting out, call on someone who lives at the home ground and hear what they know of the matter — a real local voice on the trouble, not a passive look around. Matches a resident of the home.',
    step: {
      action: 'ask-around',
      objective: 'call on the folk who live here and hear what they can tell you of the matter before you set out',
      completion: 'a local has told you what they know of the trouble at hand',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        { id: 'home', label: 'Location', where: [{ key: 'role:home', op: 'eq', value: true }] },
        { id: 'local', label: 'NPC', where: [{ key: 'role:giver', op: 'absent' }] },
      ],
      edges: [{ from: 'local', to: 'home', label: 'at' }],
    },
    links: [
      { to: 'local', label: 'involves' },
      { to: 'home', label: 'at' },
    ],
  }),
  // The faction backdrop — the rivalries the matter is tangled in.
  matchModule({
    key: 'ex-faction-backdrop',
    title: 'The faction backdrop',
    stage: 'exposition',
    weight: 2,
    description:
      'Word of the factions’ rivalries colours the matter — the quest is set against a real political backdrop, not a vacuum.',
    step: {
      action: 'weigh',
      objective: 'weigh how the factions’ rivalries bear on the matter at hand',
      completion: 'the party sees whose interests this touches',
      interaction: 'dialogue',
    },
    match: { nodes: [{ id: 'faction', label: 'Faction', where: [{ key: 'bent', op: 'exists' }] }] },
    links: [{ to: 'faction', label: 'involves' }],
  }),
]
