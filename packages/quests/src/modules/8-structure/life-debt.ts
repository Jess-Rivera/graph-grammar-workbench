import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// CALL IN THE LIFE-DEBT — the leverage end of a life saved. Worldgen sometimes makes your negotiation
// COUNTERPART a soul you once saved (worldgen `lifeDebt` + a remembered `lifeDebtDeed`, an `owes` edge to the
// Player): you are sent against the very person who owes you their life. The debt is yours to spend, hold, or
// release — the player's past mercy turned to present advantage:
//   • call it in (decision) — remind them what they owe and that you have come to collect; no one refuses the
//     one who pulled them from the fire → DIVERGE: the terms won clean on a debt called due, the matter
//     settled without a blow, and the debt spent.
//   • hold it (decision) — say nothing of it and win the terms on their merits; a life owed is worth more
//     kept than spent on a single parley → rejoin, the debt still yours for a graver need.
//   • forgive it (dialogue) — tell them the debt is struck from the ledger, freely; you make of a debtor a
//     friend, and win them more surely than any threat could → rejoin, an ally made of the gesture.
// Matched on a counterpart carrying `lifeDebt`, so it fires only on the rare primed run — a specific,
// grounded payoff for a life the player saved. Rising stage. Answers "use the debt to your advantage later."
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'ng-call-the-life-debt',
    title: 'A life owed across the table',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'The counterpart across the table is someone you once saved — they owe you their life. Call in the debt for the terms, hold it for a greater need, or forgive it to win a friend. Matches a negotiation counterpart who owes you a life-debt.',
    prompt:
      'the one you must treat with is no stranger — they owe you their very life, and you both know it; how do you use the debt?',
    match: {
      nodes: [
        {
          id: 'debtor',
          label: 'NPC',
          where: [
            { key: 'role:counterpart', op: 'eq', value: true },
            { key: 'lifeDebt', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'debtor', label: 'involves' },
    options: [
      {
        step: {
          action: 'call-in-the-life-debt',
          objective: 'remind them, plainly, what they owe you — and that you have come at last to collect it',
          completion:
            'they cannot meet the eye of the one who saved them and refuse; the terms are yours, the matter closed without a blow, and the debt is spent',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'a life called due, the terms won clean',
            objective:
              'you settled the whole matter on the strength of a life you once saved — no blood, no haggling, the debt called in and paid; you hold nothing over them now, but you never needed to ask twice',
          },
        },
        motivation: {
          drive: 'to spend the debt you are owed to settle this here and now, cleanly, with no one hurt',
          toward: 'debtor',
          shift: true,
        },
      },
      {
        step: {
          action: 'hold-the-life-debt',
          objective: 'say nothing of what they owe, and win the terms on their merits — keep the debt for a graver day',
          completion:
            'you never breathe a word of the debt and bargain straight; the terms are good enough, and a life owed is still yours to call when the need is greater than this',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to bank a life owed against a darker hour rather than spend it on one day’s terms',
          toward: 'debtor',
        },
      },
      {
        step: {
          action: 'forgive-the-life-debt',
          objective: 'tell them the debt is struck from the ledger, freely given back — and let that be the bargain',
          completion:
            'you release them from what they owe with nothing asked, and make of a debtor a friend for life; the terms follow easily from a gratitude that will outlast them',
          interaction: 'dialogue',
        },
        motivation: {
          drive: 'to win them for good by giving back the life they owe, worth more as a friend than a marker held',
          toward: 'debtor',
          shift: true,
        },
      },
    ],
  }),
]
