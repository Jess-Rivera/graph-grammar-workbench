import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE PRIZE BITES — a fetch/heist climax is otherwise a non-event ("take up the item"). When the prize
// is PERILOUS (worldgen flagged it: a death-ward set on it, an old curse bound in, or a living thing
// sealed within), the moment of seizure becomes a real, dangerous beat — and how you meet it is a
// choice with a cost. Fires in the falling stage, right after the grab, so the prize turns on you the
// instant it is yours:
//   • MASTER IT (skillcheck) — disarm the ward / cleanse the curse / cage the thing before it bites.
//   • PAY THE PRICE (decision) — take the hit and bear it away anyway; you keep the prize, and its mark.
//   • LEAVE IT (DIVERGE) — judge it too dear to carry: destroy or abandon it, and end the quest without
//     the prize but free of its price.
// Matches the perilous prize Item; fetch/heist only (the prize's nature is grounded in `perilKind`).
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'pp-the-prize-bites',
    title: 'The prize bites',
    stage: 'falling',
    uncapped: true,
    weight: 9,
    description:
      'The prize was never safely had: as your hand closes on it, its peril wakes — a ward springs, a bound curse takes hold, or the thing sealed within strains loose. Master it, pay its price and bear it away anyway, or judge it too dear and leave it. Matches a prize the worldgen marked perilous.',
    prompt: 'the prize is yours — and the instant you take it up, its peril turns on you; how do you answer?',
    match: {
      nodes: [{ id: 'prize', label: 'Item', where: [{ key: 'perilous', op: 'eq', value: true }] }],
    },
    about: { to: 'prize', label: 'involves' },
    options: [
      {
        step: {
          action: 'master-the-prize',
          objective: 'meet the prize’s peril in the moment — disarm the ward, hold off the curse, or cage the thing',
          completion: 'you master the danger in time; the prize is yours, and clean',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to take the prize whole and unmarked, on skill rather than sacrifice', toward: 'prize' },
      },
      {
        step: {
          action: 'pay-the-price',
          objective: 'take the hit, bear the curse, hold the straining thing — and carry the prize away regardless',
          completion: 'you bear the prize off, but you carry its mark with you now — a price paid in full',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to let nothing — not a ward, not a curse — stand between you and the prize',
          toward: 'prize',
        },
      },
      {
        step: {
          action: 'leave-the-prize',
          objective: 'judge the prize too dear to bear — destroy it, or leave it where it lies, and walk away free',
          completion: 'you will not pay its price; the prize is unmade or abandoned, and its danger with it',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the prize was too dear',
            objective:
              'you would not bear the prize’s price — it is destroyed or left behind, the commission unfilled but its peril with it',
          },
        },
        motivation: {
          drive: 'to know when a thing is not worth what it costs to carry',
          toward: 'prize',
          shift: true,
        },
      },
    ],
  }),
]
