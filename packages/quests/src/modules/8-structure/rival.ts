import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE RIVAL ON THE SAME TRAIL — a freelance PEER, after the very prize you were sent for, for a reason of their
// own (a debt to clear, a name to make, a buyer who pays better, an old score, a family claim, sheer glory).
// NOT a faction's operative (that is ri-rival-agenda) and not a menaced bystander — an independent competitor
// who crosses your path on the road to the goal. Worldgen flags such an NPC `rivalSeeker` + `rivalReason` +
// `rivalRep`. What you make of the rivalry is yours:
//   • outpace them (athletics) — beat them to it by sheer pace; they arrive to find it already taken → rejoin.
//   • make common cause (presence) — turn a competitor into a comrade: their blade for the hard part, the take
//     and the glory split → rejoin (two are better than one against what guards the prize).
//   • sell them the claim (decision) — stand aside, let them carry it off and deliver it for their own fee,
//     and take a quiet cut → DIVERGE to a grey ending: coin in your purse, but the work was never yours, and
//     your patron never learns whose hand truly won the day.
// Matched on the `rivalSeeker` flag, so it fires only on the rare primed prize-hunt — a recurring-rival foil
// with a face and a motive, the player's to outrun, recruit, or buy off. Rich NPC interaction + a varied,
// morally-grey end-state where the quest is "won" by another hand.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'rl-the-rival',
    title: 'A rival on the same trail',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'A freelance peer is after the same prize for a reason of their own. Outpace them, make common cause, or sell them the claim for a cut. Matches a rivalSeeker NPC.',
    prompt:
      'you are not the only one on this trail — another is after the same prize, and your roads have crossed; what do you make of the rivalry?',
    match: {
      nodes: [{ id: 'rival', label: 'NPC', where: [{ key: 'rivalSeeker', op: 'eq', value: true }] }],
    },
    about: { to: 'rival', label: 'involves' },
    options: [
      {
        step: {
          action: 'outpace-the-rival',
          objective: 'drive hard and reach the prize before they can — leave them arriving to find it already taken',
          completion:
            'you push past every delay and reach it first; the rival comes up on cold tracks and an empty place, beaten to it by nothing but your pace',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('athletics'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to win on pace alone and leave the rival nothing but your dust',
          toward: 'rival',
        },
      },
      {
        step: {
          action: 'make-common-cause',
          objective:
            'win the rival over to a shared effort — their blade for the hard part, the take and the glory split between you',
          completion:
            'you strike a bargain instead of a blow; for this one prize you run together, and two are better than one against what stands in the way',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to turn a competitor into a comrade for the harder fight that waits ahead',
          toward: 'rival',
          shift: true,
        },
      },
      {
        step: {
          action: 'sell-the-claim',
          objective:
            'strike a quiet bargain — stand aside, let them carry off the prize, and take a cut of what they are paid for it',
          completion:
            'you shake on it and step back; let them run the road and the risk, and take your share for the claim you sold',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the claim sold for a cut',
            objective:
              'you stand aside and let the rival carry off the prize and deliver it for their own fee; a quiet share of it finds your purse, and your patron never learns whose hand truly won the day — coin enough, but the work was never yours',
          },
        },
        motivation: {
          drive: 'to take the sure, smaller coin and let another run the danger',
          toward: 'rival',
          shift: true,
        },
      },
    ],
  }),
]
