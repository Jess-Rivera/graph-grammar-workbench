import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE TRUE COMMISSION — the quest itself was a deception. A dishonourable patron's stated objective
// masked a darker true purpose, and you have been their unwitting instrument: the relic you fetched is
// to be turned into a weapon, the soul you "rescued" is to be silenced, the proof you gathered is to
// damn an innocent. Worldgen flags such a patron `trueIntent`; mid-quest the truth comes out, and what
// you do about it is a real reckoning — a celebrated twist (you served a villain unknowing):
//   • HONOUR THE COIN (you were paid; deliver as bid despite knowing) — rejoin, complicit.
//   • REFUSE THE DEED (you will not be their instrument — walk, or deny them what they sent you for) —
//     DIVERGE to its own ending.
//   • TURN IT AGAINST THEM (use what you have gained to thwart the patron — expose them, deny them, or
//     hand the prize to the end they meant to wrong) — DIVERGE.
// A rare, world-gated scenario (low-honour patrons only); falling stage (the truth lands late).
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'cm-the-true-commission',
    title: 'The true commission',
    stage: 'falling',
    uncapped: true,
    weight: 9,
    description:
      'The truth of the job comes out: the patron’s real purpose is darker than the commission, and you have been their instrument. Honour the coin and deliver as bid, refuse to be their tool, or turn what you hold against them. Matches a patron worldgen flagged with a hidden true intent.',
    prompt: 'you learn what the patron truly meant by this — and that you have served it; what now?',
    match: {
      nodes: [
        {
          id: 'patron',
          label: 'NPC',
          where: [
            { key: 'role:giver', op: 'eq', value: true },
            { key: 'trueIntent', op: 'exists' },
          ],
        },
      ],
    },
    about: { to: 'patron', label: 'involves' },
    options: [
      {
        step: {
          action: 'honour-the-coin',
          objective: 'you took their coin — do as you were bid and let the rest be on their conscience, not yours',
          completion:
            'you deliver as commissioned, knowing now what it serves; the patron has their way, and you a share of it',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to keep your word to the one who paid, and not look too hard at the why',
          toward: 'patron',
        },
      },
      {
        step: {
          action: 'refuse-the-deed',
          objective: 'you will not be the hand that does this — walk away, and deny them what they truly sent you for',
          completion: 'you down tools and keep what you hold from them; the dark purpose goes unserved, the fee unpaid',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'you would not be their instrument',
            objective:
              'you refused the true commission and denied the patron their design — at the cost of the work and the pay',
          },
        },
        motivation: {
          drive: 'to refuse to be a villain’s unknowing tool, whatever it costs you',
          toward: 'patron',
          shift: true,
        },
      },
      {
        step: {
          action: 'turn-it-against-them',
          objective:
            'turn what you have gained against the patron — expose the scheme, deny them the prize, or carry it to the end they meant to wrong',
          completion:
            'their own design is turned on them; the patron is undone by the very thing they set you to fetch',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'their own scheme, turned against them',
            objective:
              'you used what they sent you for to bring the patron down — the unwitting tool become the reckoning',
          },
        },
        motivation: {
          drive: 'to make the schemer answer for using you, with their own plot as the lever',
          toward: 'patron',
          shift: true,
        },
      },
    ],
  }),
]
