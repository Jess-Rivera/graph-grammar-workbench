import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE DEPENDANT'S DILEMMA — a forced choice with NO clean answer.
//
// Worldgen sometimes makes a commoner DEPEND on a thing for their very survival (a `depends_on` edge
// carrying the `stake`). When that thing is the quest's quarry — the "monster" is really the only
// ward holding back a worse fate, or it keeps a rival warband off their lands — bindQuest prefers it
// as the target, so the stakes collide: completing the hunt dooms an innocent. This beat MATCHES that
// (a commoner depends_on the high-threat quarry) and forks BEFORE the kill into three ends with no
// good option:
//   • press on   → rejoin the spine (the quarry falls at the climax) — and the dependant pays in full.
//   • find a way → DIVERGE: broker a hard third path that spares both, at a cost (the quarry lives).
//   • refuse     → DIVERGE: walk away to spare them — and leave the patron's contract unfulfilled.
//
// Rare and grounded; the dependant's stake makes the cost concrete, not abstract. Slay/hunt only.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'dl-dependent-quarry',
    title: 'The quarry someone needs',
    stage: 'rising',
    requires: ['Dialogue'],
    uncapped: true, // a rare, high-stakes premise — don't let the rising fill-cap starve it out
    weight: 8,
    description:
      'You learn the quarry you were sent to kill is the one thing keeping a helpless commoner alive — kill it and they are doomed. A no-win fork before the deed: press on regardless, broker a costly third way that spares both, or refuse the contract to spare them. Matches a commoner who depends on the high-threat target.',
    prompt: 'the quarry is the only thing keeping an innocent alive — do you still take its life?',
    match: {
      nodes: [
        { id: 'dependant', label: 'NPC', where: [{ key: 'station', op: 'eq', value: 'commoner' }] },
        { id: 'quarry', label: 'Foe', where: [{ key: 'threat', op: 'eq', value: 'high' }] },
      ],
      edges: [{ from: 'dependant', to: 'quarry', label: 'depends_on' }],
    },
    about: { to: 'dependant', label: 'involves' },
    options: [
      {
        step: {
          action: 'press-on',
          objective: 'harden your heart and press on with the hunt, though it will cost the innocent everything',
          completion: 'the contract comes first; what it costs them is theirs to bear',
          interaction: 'decision',
        },
        motivation: { drive: 'to finish the work you were paid for, whatever it leaves in ruins', toward: 'dependant' },
      },
      {
        step: {
          action: 'broker-third-way',
          objective:
            'find a harder road that satisfies the contract without dooming them — bind the threat, not end it',
          completion: 'a third way is wrung out at no small cost: the threat is leashed, the innocent spared',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'brokered a third way',
            objective: 'the quarry lives, leashed; the innocent is spared, and the patron must take a half-measure',
          },
        },
        motivation: {
          drive: 'to refuse the easy cruelty and pay in effort what others would pay in blood',
          toward: 'dependant',
          shift: true,
        },
      },
      {
        step: {
          action: 'refuse-contract',
          objective: 'put down the contract — you will not buy a patron’s coin with this innocent’s ruin',
          completion: 'you walk away; the patron’s work goes undone, but no innocent is broken by your hand',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'refused the contract',
            objective: 'the quarry lives and the innocent with it; the patron is left wanting, and remembers it',
          },
        },
        motivation: {
          drive: 'to keep one line uncrossed, whatever the patron thinks of you after',
          toward: 'dependant',
          shift: true,
        },
      },
    ],
  }),
]
