import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// REPUTATION — the world REACTS to who the player IS. The Player node carries two rolled axes, and a
// quest plays differently depending on the player's standing in it:
//   • renown — how CELEBRATED you are. A renowned player is recognised, and doors open to their name.
//   • infamy — how FEARED you are. A feared player can cow the wary by reputation alone.
//
// Both beats MATCH the player's state against a real world NPC (a well-disposed local for renown, an
// opposing operative for infamy), so they fire only when the player has actually earned the standing
// — player-state reactivity, expressed as a CHOICE with different skill checks. Rolled per quest, so
// they surface on a varying subset (novelty by probability), never every time.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'rp-renown-opens-doors',
    title: 'Your renown precedes you',
    stage: 'rising',
    // Capped (competes for the rising slot) so reputation colour stays OCCASIONAL — a quest reacting
    // to who you are now and then, not a side-scene bolted onto every social job (coherence).
    weight: 5,
    requires: ['Dialogue'],
    description:
      'A celebrated player (high renown) is recognised by a well-disposed local, who is eager to help the famous name in their midst. The player chooses how to use the recognition. Fires only when the player has the renown and there is a local to be impressed.',
    prompt: 'a local recognises your celebrated name — how do you trade on it?',
    match: {
      nodes: [
        {
          id: 'self',
          label: 'Player',
          where: [{ key: 'renown', op: 'gte', value: 72 }],
        },
        {
          id: 'admirer',
          label: 'NPC',
          where: [
            { key: 'role', op: 'absent' },
            { key: 'station', op: 'eq', value: 'commoner' },
            { key: 'affinity', op: 'gte', value: 40 },
          ],
        },
      ],
    },
    about: { to: 'admirer', label: 'involves' },
    options: [
      {
        step: {
          action: 'accept-aid',
          objective: 'graciously accept the admirer’s offered help — a hand gladly given to a name they revere',
          completion: 'a willing local throws in with you, glad to aid the famous',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to let a hard-won name earn the help it deserves', toward: 'admirer' },
      },
      {
        step: {
          action: 'trade-name',
          objective: 'trade on your renown to talk loose what they know — a famous face loosens tongues',
          completion: 'your name buys you what coin might not have',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('easy') }, edge: 'check' },
        motivation: { drive: 'to spend your fame like coin while it still buys something', toward: 'admirer' },
      },
      {
        step: {
          action: 'stay-incognito',
          objective: 'wave off the recognition and keep a low profile — some work is better done unremarked',
          completion: 'you pass on unremarked, the moment let go',
          interaction: 'decision',
        },
        motivation: { drive: 'to keep this quiet, whatever your name is worth elsewhere', toward: 'admirer' },
      },
    ],
  }),

  branchMatchModule({
    key: 'rp-feared-reputation',
    title: 'Your name is feared here',
    stage: 'rising',
    // Capped (see rp-renown-opens-doors) — occasional reputation colour, not a fixture.
    weight: 5,
    requires: ['Dialogue'],
    description:
      'A feared player (high infamy) meets an opposing operative who knows exactly who they are — and is afraid. The player can press that fear or set it aside, a choice expressed through different approaches. Fires only when the player is infamous and a wary adversary is at hand.',
    prompt: 'an opposing operative recognises your fearsome name — and falters; how do you use it?',
    match: {
      nodes: [
        {
          id: 'self',
          label: 'Player',
          where: [{ key: 'infamy', op: 'gte', value: 72 }],
        },
        {
          id: 'wary',
          label: 'NPC',
          where: [{ key: 'adversary', op: 'eq', value: true }],
        },
      ],
    },
    about: { to: 'wary', label: 'involves' },
    options: [
      {
        step: {
          action: 'cow-them',
          objective: 'let your fearsome reputation do the work — cow them into standing aside without a blow',
          completion: 'they yield to the weight of your name and clear your path',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('intimidation'), difficulty: lit('easy') }, edge: 'check' },
        motivation: { drive: 'to win the path with the fear your name already carries', toward: 'wary' },
      },
      {
        step: {
          action: 'turn-fear',
          objective: 'turn their fear to your use — extract what they know rather than simply frighten them off',
          completion: 'fear loosens their tongue, and you leave knowing more than you came with',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('coercion'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to wring use, not just retreat, out of the fear you inspire', toward: 'wary' },
      },
      {
        step: {
          action: 'show-restraint',
          objective: 'set the menace aside and speak them fairly — a feared name need not always be drawn',
          completion: 'you let the fear pass unspent; they remember you the kinder for it',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to be more than the name they flinch from', toward: 'wary' },
      },
    ],
  }),
]
