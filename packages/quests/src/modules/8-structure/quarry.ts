import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE WORTHY QUARRY — not every slay/hunt target is a mindless beast. When the quarry is INTELLIGENT
// (high intellect), the kill becomes a SCENE with a real choice rather than a foregone conclusion —
// the "monster with a mind" the best hunts turn on. Faced at the brink, before the killing blow:
//   • fight it to the death → rejoin: the hunt ends the way it was paid to (the climax kill).
//   • offer it terms        → DIVERGE: it yields and lives, bound to terms — the contract subverted
//                             for a wiser end (and a foe who remembers the mercy).
//   • duel of champions     → DIVERGE: settle it honourably, blade to blade — it falls with honour.
// Matched on the high-threat quest quarry with the wit to be reasoned with, so it fires only for a
// quarry that earns the scene — rare and grounded (an intelligent quarry, ~1 in 4). Slay/hunt only.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'wq-worthy-quarry',
    title: 'A quarry with a mind',
    stage: 'rising',
    // Uncapped: when the quarry is genuinely intelligent the confrontation IS the point of the hunt,
    // so let it happen rather than be starved by the rising fill-cap. Already rare (gated on a high-
    // intellect quarry, ~1 in 4), and gated differently from the other slay/hunt branches, so they
    // seldom pile up.
    uncapped: true,
    weight: 8,
    requires: ['Combat'],
    description:
      'The quarry proves no dumb beast but a thinking thing that can be spoken to, bargained with, or met in single combat — so its end is a choice, not a foregone kill. Matches an intelligent (high-intellect) high-threat quarry.',
    prompt: 'the quarry is no mindless beast but a thinking thing — how do you end the hunt?',
    match: {
      nodes: [
        {
          id: 'quarry',
          label: 'Foe',
          where: [
            { key: 'threat', op: 'eq', value: 'high' },
            { key: 'intellect', op: 'gte', value: 65 },
          ],
        },
      ],
    },
    about: { to: 'quarry', label: 'involves' },
    options: [
      {
        step: {
          action: 'fight-to-death',
          objective: 'give the quarry no quarter and finish the hunt the way it was bought — to the death',
          completion: 'you steel yourself to end it by the blade, mind or no mind',
          interaction: 'combat',
        },
        motivation: { drive: 'to do the work you were paid for, whatever the thing can say', toward: 'quarry' },
      },
      {
        step: {
          action: 'offer-terms',
          objective: 'offer the quarry terms — a chance to yield and live, if it will be bound by them',
          completion: 'the quarry takes the terms over its life; the contract is subverted for a wiser end',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'the quarry yielded to terms',
            objective: 'it lives, bound by the bargain you struck — and it will remember who spared it',
          },
        },
        motivation: {
          drive: 'to win a wiser end than a corpse — and a debt owed instead of a grave',
          toward: 'quarry',
          shift: true,
        },
      },
      {
        step: {
          action: 'duel-champions',
          objective: 'put aside the ambush and meet the quarry in single combat, blade to blade, as it deserves',
          completion: 'the duel is fought honourably; the quarry falls with its dignity, and yours, intact',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'won the duel of champions',
            objective: 'the quarry falls with honour, met as an equal rather than run down like a beast',
          },
        },
        motivation: {
          drive: 'to grant a worthy foe a worthy death, and take one cleanly',
          toward: 'quarry',
          shift: true,
        },
      },
    ],
  }),
]
