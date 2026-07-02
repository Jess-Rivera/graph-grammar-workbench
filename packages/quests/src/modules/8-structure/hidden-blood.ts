import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE HIDDEN BLOOD — the rescue you were paid for is not the errand you thought. Sometimes the patron's stated
// reason masks a buried truth: the one you freed is the patron's OWN BLOOD (worldgen flags the captive
// `kinToGiver` + the `kinTie` — a child given up, a sibling never owned to, a parent let to be thought dead).
// It comes out on the road home, and what you do with the knowing is yours to choose:
//   • acknowledge it (dialogue) — bring it into the open and let the patron own their blood at last → rejoin:
//     the truth told, a family knit back together, and a patron who will not forget you did it kindly.
//   • keep their secret (decision) — say nothing, hand the captive back, and let the patron keep their mask
//     intact; some truths are not yours to spend → rejoin: a discretion the patron never even knows to thank.
//   • hold it over them (decision) — the patron's buried shame is yours now, worth more held than told →
//     DIVERGE: you leave with a patron beholden to your silence, a hold over them that outvalues any fee.
// Matched on the `kinToGiver` flag, so it fires only on the rare primed run — a real hidden-kin rescue, not
// every one. A relationship reveal (distinct from the captive's deadlines/afflictions), the player's to weigh.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'kr-the-hidden-blood',
    title: 'The one you freed is the patron’s own',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'The one you freed is secretly the patron’s own blood — a tie the patron buried and never owned to. Bring it into the open, keep their secret, or hold the buried shame over them. Matches a rescue captive who is the patron’s hidden kin.',
    prompt:
      'the one you freed lets slip what your patron never would — they are the patron’s own buried blood, a tie the patron would deny to your face; what do you do with the knowing?',
    match: {
      nodes: [
        {
          id: 'kin',
          label: 'NPC',
          where: [
            { key: 'role:captive', op: 'eq', value: true },
            { key: 'kinToGiver', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'kin', label: 'involves' },
    options: [
      {
        step: {
          action: 'acknowledge-the-blood',
          objective: 'bring the truth into the open and put the patron’s own blood back into their arms, named at last',
          completion:
            'you hand them back not as a charge but as kin, and watch a thing buried for years come into the light — the patron will not forget who did them that kindness',
          interaction: 'dialogue',
        },
        motivation: {
          drive: 'to knit a family back together rather than let a buried truth stay buried',
          toward: 'kin',
        },
      },
      {
        step: {
          action: 'keep-their-secret',
          objective: 'say nothing of what you know, hand the captive back, and let the patron keep their mask whole',
          completion:
            'you hand them over with not a word of the blood between them, and leave the patron their secret — a discretion they will never know to thank you for',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to leave a buried truth buried, since some secrets are not yours to spend',
          toward: 'kin',
        },
      },
      {
        step: {
          action: 'hold-it-over-them',
          objective:
            'keep the patron’s buried shame in your pocket — a thing worth far more held in silence than ever told',
          completion:
            'you say nothing aloud, but you let the patron see, in one look, that you know — and walk away with a hold over them no coin could buy',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'a patron beholden to your silence',
            objective:
              'you left with the patron’s buried blood-secret in your keeping — not a fee, but a hold over them that will outlast it; they will give you what you ask hereafter, and fear the day you stop asking',
          },
        },
        motivation: {
          drive: 'to bank a patron’s buried shame as leverage, worth more than any one purse',
          toward: 'kin',
          shift: true,
        },
      },
    ],
  }),
]
