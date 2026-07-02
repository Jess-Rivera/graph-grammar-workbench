import { lit, pn } from 'graph-grammar'
import { branchMatchModule, subSlotLabel, type BeatDescriptor } from '../kit.ts'

// A patron primed to BETRAY (low standing, or a grasping/faithless sort) springs an ambush at the
// hand-over instead of paying — so there is NO reward to take. This NAC suppresses any reward beat when
// such a patron is present, the same gate `de-claim-due` carries; the betrayal denouement pays out in
// conflict, not coin.
const notBetrayingPatron = [
  {
    nodes: [
      pn('betrayer', 'NPC', {
        predicates: [
          { key: 'role:giver', op: 'eq' as const, value: true },
          { key: 'willBetray', op: 'eq' as const, value: true },
        ],
      }),
    ],
    edges: [],
  },
]

// MORAL CHOICES — real player agency is the freedom to be good, neutral, OR bad, and to live with
// it. These beats put genuinely consequential moral forks into a quest: take more than your due,
// prey on the helpless, move against a whole faction — or give your reward away for something coin
// can't buy. Each is a `branchMatchModule` so all three stances sit side by side as live options.
export const modules: BeatDescriptor[] = [
  // THE REWARD, AND WHAT YOU DO WITH IT — keep your due / extort more (selfish) / give it back
  // (selfless, for a rarer boon: greater standing and a secret or treasure coin can't buy).
  branchMatchModule({
    key: 'mr-reward-fork',
    title: 'What to do with the reward',
    stage: 'denouement',
    slotLabel: subSlotLabel('denouement', 'settlement'),
    weight: 6,
    // uncapped so it reliably fires on the settlement slot AFTER the mandatory reward-claim, rather
    // than losing the (capped) slot to it.
    uncapped: true,
    description:
      'With the work done and the reward there for the taking, a moral fork: take exactly your due, lean on the patron for MORE than was agreed (selfish — their goodwill sours), or REFUSE the coin entirely (selfless — the moved patron answers with greater standing and a secret, or a treasure, worth more than coin).',
    prompt: 'the reward is yours — take your due, squeeze more, or give it back?',
    match: {
      nodes: [{ id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] }],
      // no reward to weigh when the patron springs an ambush instead of paying — the betrayal
      // denouement takes the slot and pays out in conflict, not coin.
      nac: notBetrayingPatron,
    },
    about: { to: 'giver', label: 'involves' },
    options: [
      {
        step: {
          action: 'take-due',
          objective: 'take exactly the coin you were promised and be on your way',
          completion: 'the bargain is honoured on both sides — fair and done',
          interaction: 'acquisition',
        },
      },
      {
        step: {
          action: 'extort',
          objective: 'lean on the patron for more than was agreed, now the work is theirs and yours to withhold',
          completion: 'you walk away richer — and the patron will remember being squeezed',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('intimidation'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to wring every last coin out of them while you hold the whip hand', toward: 'giver' },
      },
      {
        step: {
          action: 'give-back',
          objective: 'refuse the coin and tell the patron to keep it — you did not do this for pay',
          completion:
            'the patron is moved past words; your standing with their people soars, and they press on you a secret — or a treasure — worth more than the purse you waved away',
          interaction: 'dialogue',
        },
        aux: {
          label: 'Item',
          props: {
            role: lit('boon'),
            'role:boon': lit(true),
            name: lit('a secret, or a treasure, given in thanks for the coin refused'),
          },
          edge: 'rewards',
        },
        motivation: { drive: 'to be owed goodwill, not coin — that buys more in the end', toward: 'giver' },
      },
    ],
  }),
  // PREY ON THE HELPLESS — a vulnerable soul is at the party's mercy. Spare them (good), rob them
  // (selfish), or get rid of them so they can never speak of you (evil).
  branchMatchModule({
    key: 'mr-prey-on-helpless',
    title: 'A soul at your mercy',
    stage: 'rising',
    weight: 4,
    description:
      'A vulnerable, frightened soul is at the party’s mercy with no one to stop them — a real test of character. Spare them (and maybe help them), rob them of what little they have, or make certain they can never name you. Each figure faced at most once.',
    prompt: 'a vulnerable soul is at your mercy — what do you do?',
    match: {
      nodes: [
        {
          id: 'wretch',
          label: 'NPC',
          where: [
            { key: 'station', op: 'eq', value: 'commoner' },
            { key: 'safety', op: 'lte', value: 45 },
            { key: 'role', op: 'absent' },
            { key: 'entangled', op: 'absent' },
            { key: 'preyed', op: 'absent' },
          ],
          set: { preyed: lit(true) },
        },
      ],
    },
    about: { to: 'wretch', label: 'involves' },
    options: [
      {
        step: {
          action: 'spare',
          objective: 'leave the helpless soul be — or even set them on a safer road',
          completion: 'they are left whole, and remember a kindness',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to be the kind of party that does not prey on the weak', toward: 'wretch' },
      },
      {
        step: {
          action: 'rob',
          objective: 'take what little the helpless soul has, since no one is here to stop you',
          completion: 'you are a few coins richer and they are left with less than nothing',
          interaction: 'acquisition',
        },
        aux: {
          label: 'Item',
          props: { role: lit('loot'), 'role:loot': lit(true), name: lit('what little they had') },
          edge: 'rewards',
        },
        motivation: { drive: 'to take what you can while there is no one to answer to', toward: 'wretch' },
      },
      {
        step: {
          action: 'silence',
          objective: 'make certain the helpless soul can never name you, whatever it takes',
          completion: 'there is one fewer witness in the world, and a stain on the party that does not wash out',
          interaction: 'combat',
        },
        motivation: { drive: 'to leave nothing alive that could ever testify against you', toward: 'wretch' },
      },
    ],
  }),
  // MOVE ON A FACTION — the quest gave you leverage over a whole power bloc. Leave their affairs be,
  // sell them out for your own gain (selfish), or move to break them for good (evil).
  branchMatchModule({
    key: 'mr-move-on-faction',
    title: 'A reckoning with a faction',
    stage: 'falling',
    weight: 4,
    description:
      'The work has handed the party leverage over a whole faction. Leave their affairs alone, sell them out to a rival for your own profit, or use what you hold to move against the bloc and break it for good — a choice that reshapes the world past this one quest.',
    prompt: 'you hold leverage over a faction now — leave it, sell them out, or break them?',
    match: {
      nodes: [
        { id: 'bloc', label: 'Faction', where: [{ key: 'reckoned', op: 'absent' }], set: { reckoned: lit(true) } },
      ],
    },
    about: { to: 'bloc', label: 'involves' },
    options: [
      {
        step: {
          action: 'leave-be',
          objective: 'leave the faction’s affairs alone — their reckoning is not yours to force',
          completion: 'the bloc goes on as it was, none the wiser for the power you held over it',
          interaction: 'decision',
        },
      },
      {
        step: {
          action: 'sell-out',
          objective: 'sell what you hold over the faction to a rival bloc, for your own profit',
          completion: 'you are paid well, and a rival is the stronger for what you handed them',
          interaction: 'dialogue',
        },
        aux: {
          label: 'Item',
          props: { role: lit('loot'), 'role:loot': lit(true), name: lit('a rival’s fat purse for the betrayal') },
          edge: 'rewards',
        },
        motivation: { drive: 'to turn the leverage into coin and let the blocs tear at each other', toward: 'bloc' },
      },
      {
        step: {
          action: 'break-them',
          objective: 'use what you hold to move against the faction and break it for good',
          completion: 'the bloc is broken on the strength of what you knew; the map of power is redrawn',
          interaction: 'skillcheck',
        },
        motivation: { drive: 'to end them entirely while you have the means, and damn the cost', toward: 'bloc' },
      },
    ],
  }),
]
