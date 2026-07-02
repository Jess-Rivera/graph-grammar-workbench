import { lit } from 'graph-grammar'
import { matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE PLAYER'S PAST — someone in this quest remembers the protagonist, and what passed between them.
//
// Worldgen seeds a few named NPCs with a memory of the PLAYER (a `remembers` edge NPC→Player carrying
// the `deed` + a `sentiment`, mirrored onto the NPC as `recallsPlayer`): a WRONG the player once did
// them, or a DEBT they owe. These beats fire ONLY when such an NPC also holds a quest role this run —
// the player's own history catching up, grounded in player state rather than the world alone:
//
//   • AN OLD SCORE (rising) — an NPC who bears a grudge AGAINST the player for a past wrong (the mirror
//     of the usual grudge: now YOU are the one with something to answer for). A fork in how you handle
//     someone who has not forgotten: own it and make amends, give them nothing and press on, or turn
//     their grievance to your own ends.
//   • AN OLD DEBT (rising) — an NPC who owes the player an old kindness repays it with aid, unasked.
//
// Rare (capped at two memories per world, loose-coupled to a role) and morally textured — a revenge
// someone holds against the player, or a friend made good. Different every world.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'pm-old-score',
    title: 'An old score',
    stage: 'rising',
    requires: ['Dialogue'],
    uncapped: true, // gated by a rare seeded memory + a held role — don't let the rising cap starve it
    weight: 8,
    description:
      'Someone caught up in this quest knew the player before — and remembers a wrong the player did them. They have a score to settle. A fork in how you answer a grudge that is yours to own: make amends and pay what it costs, face them down and give them nothing, or turn their grievance to your advantage. Matches an NPC who remembers the player as having wronged them.',
    prompt: 'someone here has not forgotten what you did to them — how do you answer an old score?',
    match: {
      nodes: [
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'recallsPlayer', op: 'eq', value: 'wronged' },
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
          ],
        },
        { id: 'player', label: 'Player', where: [] },
      ],
      edges: [{ from: 'npc', to: 'player', label: 'remembers' }],
    },
    about: { to: 'npc', label: 'involves' },
    options: [
      {
        step: {
          action: 'make-amends',
          objective: 'own the old wrong and make what amends you can — pay the price to settle the score clean',
          completion: 'the debt of the past is squared; they will not move against you over it now',
          interaction: 'acquisition',
        },
        motivation: { drive: 'to answer for what you did rather than have it dog you the whole way', toward: 'npc' },
      },
      {
        step: {
          action: 'face-them-down',
          objective: 'give them nothing — meet the grievance head-on and press on regardless of what they think owed',
          completion: 'you offer no apology; they nurse the grudge, but it does not stop you',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to refuse to be held to ransom by an old quarrel you will not relitigate',
          toward: 'npc',
        },
      },
      {
        step: {
          action: 'turn-to-use',
          objective:
            'turn their grievance to your ends — work their guilt, or their wish to be square, to your advantage',
          completion: 'the old wrong becomes a lever; what they would settle, you spend',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to make even an old sin of yours pay its way now', toward: 'npc', shift: true },
      },
    ],
  }),

  matchModule({
    key: 'pm-old-debt',
    title: 'An old debt',
    stage: 'rising',
    requires: ['Dialogue'],
    uncapped: true,
    weight: 6,
    description:
      'Someone caught up in this quest owes the player an old kindness — and has not forgotten it. Unasked, they repay it: a warning, an open door, a hand where the road turns hard. Matches an NPC who remembers the player as having done them a good turn.',
    step: {
      action: 'old-debt-repaid',
      objective: 'accept the help freely given by someone who owes the player an old kindness and means to repay it',
      completion: 'a debt long carried is repaid — the way is a little easier for it',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'recallsPlayer', op: 'eq', value: 'indebted' },
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
          ],
        },
        { id: 'player', label: 'Player', where: [] },
      ],
      edges: [{ from: 'npc', to: 'player', label: 'remembers' }],
    },
    links: [{ to: 'npc', label: 'involves' }],
    motivation: { drive: 'to repay a kindness the player once did them, when it is their turn to give', toward: 'npc' },
  }),
]
