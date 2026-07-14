import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE OTHER ROAD, TAKEN FROM THE FIRST — an EARLY hard branch (experiment: forks belong not only at the
// tail). When the world offered a rival patron (worldgen's counter-giver), their agent reaches you at the
// very OUTSET, before you have set a foot on the patron's errand, and puts a different road before you. Most
// of the "whose side?" choices (counter.ts) only flavour the SAME quest with a betrayal and rejoin; this one
// genuinely SPLITS the quest at the inciting:
//   • hold to the commission (decision) — keep faith and run the job you were hired for → rejoin: the quest
//     proceeds as the three acts would have it.
//   • take the other road (decision) — abandon the patron's errand before it has begun and strike out on the
//     rival's instead → DIVERGE down its OWN short tail to its OWN ending, the patron's quest never run at all.
// And on that divergent road the EXPOSITION comes LATE, not up front: you commit first, and only then learn
// what the rival truly wants of you — the part of the brief they kept back until you were past turning around.
// So this single fork breaks the mould two ways: a branch at the START rather than the end, and a path that
// is NOT the exposition-first three-act shape (it ends at the inciting, the "why" delivered mid-road).
// Gated on a counter-giver, so it fires only when the world set a real rival road to take. Mercenary jobs.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'ef-the-other-road',
    title: 'A different road, before you have started',
    stage: 'inciting',
    uncapped: true,
    weight: 7,
    description:
      'Before you have set out at all, a rival patron’s agent puts a different road before you. Keep faith and run the job you were hired for, or abandon it here and take the rival’s road instead — a clean split at the very outset, the patron’s errand never run. Matches a rival patron’s counter-offer.',
    prompt:
      'you have not yet set a foot on the patron’s errand when a rival’s agent stops you with a different road entirely — which do you take?',
    match: {
      // Mutually exclusive with the counter-offer beat: both match the counter-giver, and whichever fires
      // first sets `forked` so the rival patron drives ONE of the two (a mid-quest betrayal OR this early
      // split), never both stacked.
      nodes: [
        {
          id: 'counter',
          label: 'NPC',
          where: [
            { key: 'role:counter-giver', op: 'eq', value: true },
            { key: 'forked', op: 'absent' },
          ],
          set: { forked: lit(true) },
        },
      ],
    },
    about: { to: 'counter', label: 'involves' },
    options: [
      {
        step: {
          action: 'hold-to-the-commission',
          objective:
            'keep faith with the patron who hired you and set out on the errand you took, the rival’s road refused',
          completion:
            'you turn the rival’s agent away and hold to your word — the job you were hired for is the job you will run',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to keep faith with the one who hired you, whatever the other road might pay',
          toward: 'counter',
        },
      },
      {
        step: {
          action: 'take-the-other-road',
          objective:
            'abandon the patron’s errand before it has begun and throw in with the rival, taking their road instead',
          completion:
            'you leave the patron’s commission unstarted and turn down the rival’s road — a different quest entirely, taken from the first step',
          interaction: 'decision',
        },
        diverge: {
          steps: [
            {
              action: 'set-out-on-the-rivals-road',
              objective:
                'set out on the rival’s errand in place of the one you were hired for, the patron left with your dust',
              completion: 'you are on the rival’s road and the patron’s job is so much wasted breath behind you',
              // Narrative bridge into this fork's own ending — nothing to physically anchor (the
              // rival's road is off the map you know), so it auto-advances to the divergent close.
              interaction: 'system',
            },
            {
              // LATE EXPOSITION — the brief the rival kept back until you were committed and past turning round.
              action: 'learn-the-rivals-true-aim',
              objective:
                'learn, only now that you are committed and past turning back, what the rival truly wants of you — the part of the brief they kept until your road was set',
              completion:
                'the rival lays out at last what this road is really for — a thing they would never have told you at the crossroads, and would not have got you for the telling',
              interaction: 'skillcheck',
              check: { skill: 'insight', difficulty: 'moderate' },
            },
          ],
          ending: {
            outcome: 'the other road, taken from the first',
            objective:
              'you never ran the errand you were hired for at all — you took the rival’s road from the very outset and saw their work done instead, the patron left with an empty promise; where that road led was your own affair, and no business of the one you walked out on',
          },
        },
        motivation: {
          drive:
            'to take the better road the moment it is offered, and owe the patron who hired you nothing but their dust',
          toward: 'counter',
          shift: true,
        },
      },
    ],
  }),
]
