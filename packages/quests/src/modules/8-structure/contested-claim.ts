import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE RIGHTFUL CLAIMANT — a prize that was someone's BEFORE your patron coveted it.
//
// Worldgen sometimes gives a coveted relic a RIGHTFUL CLAIMANT (a `claims` edge carrying the `basis`):
// it was looted from their kin, their people forged it, it is their village's sacred trust. When that
// relic is the quest's prize, recovering it is no clean grab — the patron who hired you merely WANTS
// it, but the person before you has a true right to it. This beat MATCHES that (an NPC claims the
// quest's `role:objective` item) and forks AT THE PRIZE, once it is in hand, into three end-states:
//   • deliver to the patron → rejoin the spine: honour the contract, keep your fee — and walk past a
//                             true claim to do it.
//   • return to the owner   → DIVERGE: give it back, defy the patron, forfeit the reward — and earn a
//                             gratitude that is its own kind of payment.
//   • broker a third way    → DIVERGE: a hard bargain — a copy, a lesser token, a share — that sends
//                             the relic home without sending you away empty-handed.
//
// Rare and grounded; the claim's `basis` makes the cost concrete, not abstract. The claimant is never
// the coveter and never a foe (worldgen sees to that) — they have a right, not a grudge. Fetch / heist
// only (the archetypes that recover a coveted prize). Composes with the patron-betrayal denouement and
// the reward-fork: who the prize is FOR is settled here, before the hand-over.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'rc-rightful-claim',
    title: 'The prize someone has a right to',
    stage: 'falling',
    requires: ['Dialogue'],
    uncapped: true, // a rare, grounded premise — don't let the falling fill-cap starve it out
    // Rarity comes from the WORLD GATE, not from losing a slot roll: a claim is seeded on only ~45% of
    // coveted relics, and the bound objective is only sometimes the claimed one. So when that rare
    // premise DOES hold, the dilemma should reliably land rather than be diluted by the crowded falling
    // stage (reward-fork, aftermath, reversal). Weighted well above its falling peers (4–7) to that end.
    weight: 18,
    description:
      'You learn the prize you recovered was taken from someone with a true right to it — your patron only covets it. A no-clean-answer fork once it is in hand: deliver it as commissioned and keep your fee, return it to its rightful owner and defy the patron, or broker a hard third way. Matches an NPC who claims the quest’s objective relic.',
    prompt: 'the prize was someone’s before your patron wanted it — whose hand does it end up in?',
    match: {
      nodes: [
        { id: 'prize', label: 'Item', where: [{ key: 'role:objective', op: 'eq', value: true }] },
        { id: 'claimant', label: 'NPC', where: [{ key: 'dead', op: 'absent' }] },
      ],
      edges: [{ from: 'claimant', to: 'prize', label: 'claims' }],
    },
    about: { to: 'claimant', label: 'involves' },
    options: [
      {
        step: {
          action: 'deliver-as-commissioned',
          objective: 'carry the prize to the patron as you were hired to, a true claim or no',
          completion: 'the contract is kept; whose it was before is not your concern, you tell yourself',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to honour the work you took coin for, and let the claim be someone else’s grief',
          toward: 'claimant',
        },
      },
      {
        step: {
          action: 'return-to-owner',
          objective: 'put the prize back into the hands it was taken from, and let the patron’s fee go',
          completion: 'the relic goes home; the patron is left wanting, but you are owed a gratitude coin cannot buy',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'returned the prize to its rightful owner',
            objective:
              'the relic is back where it belongs; the patron is crossed and remembers it, the claimant in your debt',
          },
        },
        motivation: {
          drive: 'to right a theft rather than profit by it, whatever the patron makes of you after',
          toward: 'claimant',
          shift: true,
        },
      },
      {
        step: {
          action: 'broker-a-settlement',
          objective:
            'wring a third way — a copy, a lesser token, a share — that sends the true relic home and still squares the patron',
          completion:
            'a hard bargain holds: the relic goes back, and the patron takes a half-measure without knowing the whole of it',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'brokered a settlement over the prize',
            objective:
              'the relic is home and the patron half-satisfied — a peace that cost you more effort than either would guess',
          },
        },
        motivation: {
          drive: 'to refuse the clean betrayal and the clean loss alike, and buy both with your wits',
          toward: 'claimant',
          shift: true,
        },
      },
    ],
  }),
]
