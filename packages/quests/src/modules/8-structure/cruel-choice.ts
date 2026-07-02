import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE CRUELER CHOICE — save one, not both.
//
// The one you were sent for is sometimes not the only soul held: worldgen seeds a SECOND captive (a
// real world commoner flagged `fellowCaptive`, carrying a `plight`) in the same hands. Circumstance —
// the alarm raised, the one boat out, the hour — means you can free ONE. A forced sacrifice with no
// clean answer, and three genuinely different ends:
//   • keep the contract → rejoin the spine: free the one you were paid to, and live with leaving the
//     other (the rescue you were hired for succeeds).
//   • save the other    → DIVERGE: free the one in worse need and let the contract fall — you saved a
//     life the patron never paid for, and answer for the one you were sent for.
//   • gamble for both    → DIVERGE: refuse to choose and try to get them both clear, against the odds.
//
// The fellow's plight (a child no one is coming for, an old foe, a healer the valley needs) pulls the
// choice a different way each time. Grounded in a real second person, rare, and a true dilemma.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'cc-save-one',
    title: 'Save one, not both',
    stage: 'rising',
    requires: ['Dialogue'],
    uncapped: true, // gated by a rare seeded second captive — don't let the rising cap starve it
    weight: 9,
    description:
      'The one you were sent for is not the only soul held — and you can free only one. Keep the contract and free the one you were paid to (and leave the other), free the one in worse need and let the contract fall, or refuse to choose and gamble to get both out. Matches a captive held alongside a seeded fellow captive.',
    prompt: 'you can free only one of them — which life do you carry out, and which do you leave?',
    match: {
      nodes: [
        { id: 'captive', label: 'NPC', where: [{ key: 'role:captive', op: 'eq', value: true }] },
        { id: 'fellow', label: 'NPC', where: [{ key: 'fellowCaptive', op: 'eq', value: true }] },
      ],
    },
    about: { to: 'fellow', label: 'involves' },
    options: [
      {
        step: {
          action: 'keep-contract',
          objective: 'free the one you were sent for and get them clear — and leave the other to their fate',
          completion: 'you carry out the one you were paid to save; the other is left behind, and you will carry that',
          interaction: 'decision',
        },
        motivation: { drive: 'to do the job you took, and not let the rest unmake it', toward: 'captive' },
      },
      {
        step: {
          action: 'save-the-other',
          objective: 'free the one in worse need instead — and let the contract, and the one you were sent for, fall',
          completion: 'you carry out the other; the patron’s charge is lost, and the patron will not forgive it',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'saved the other, not the one you were sent for',
            objective: 'a life the patron never paid for walks free; the contract is failed, and answered for',
          },
        },
        motivation: {
          drive: 'to weigh a life by more than whose coin paid for it',
          toward: 'fellow',
          shift: true,
        },
      },
      {
        step: {
          action: 'gamble-for-both',
          objective: 'refuse to choose — throw everything into getting both of them out before the chance is gone',
          completion: 'against the odds and at no small cost, you get them both clear',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'saved them both against the odds',
            objective:
              'you would not leave either, and somehow brought them both out — bloodied, but neither left behind',
          },
        },
        motivation: {
          drive: 'to refuse the choice itself, whatever it costs you to make that true',
          toward: 'fellow',
          shift: true,
        },
      },
    ],
  }),
]
