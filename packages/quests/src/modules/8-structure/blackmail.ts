import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE HEART'S HOSTAGE — leverage a counterpart through someone they SECRETLY LOVE. Worldgen sometimes gives
// a patron a `secretBond` (they secretly love/shield another — a thing they would be ruined to have known),
// emitting a secret `protects` edge to that beloved. When such a patron is your NEGOTIATION COUNTERPART, you
// hold their heart, not merely a guilty deed, and how you wield it is a sharper moral choice than ordinary
// blackmail — because the leverage is an innocent third party who never chose to be in your game:
//   • expose the bond (intimidation) — threaten to make the love public unless they yield; they crumble, but
//     you have made an enemy and put a name to a cruelty.
//   • pledge discretion (negotiation) — swear their secret stays buried in exchange for the terms; a quieter
//     leverage they will be grateful for, the beloved never the wiser.
//   • keep their secret (decision) — refuse to drag the beloved into it and win them honestly → DIVERGE: the
//     leverage goes unused, and you earn a counterpart who will trust you hereafter.
// DISTINCT from ng-leverage-the-secret (which blackmails a GUILTY DEED and diverges on the blackmail): this
// matches a secret LOVE (`secretBond` + a `protects`-bound beloved) and diverges on the path of MERCY. So a
// negotiation can be levered two different ways with two different moral textures. Negotiate only; rising.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'bl-the-hearts-hostage',
    title: 'The one they cannot lose',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'Your counterpart secretly loves another — a bond they would be ruined to have known. Threaten to expose it, trade your silence for the concession, or refuse to drag an innocent into the bargain. Matches a negotiation counterpart who harbours a secret love.',
    prompt:
      'you have learned who your counterpart secretly loves — a bond their world must never know of — how do you use it across the table?',
    match: {
      nodes: [
        {
          id: 'mark',
          label: 'NPC',
          where: [
            { key: 'role:counterpart', op: 'eq', value: true },
            { key: 'secretBond', op: 'eq', value: true },
          ],
        },
        { id: 'beloved', label: 'NPC' },
      ],
      edges: [{ from: 'mark', to: 'beloved', label: 'protects' }],
    },
    about: { to: 'mark', label: 'involves' },
    options: [
      {
        step: {
          action: 'expose-the-bond',
          objective:
            'let them know that you know who they love — and that the secret stays buried only if they grant what you came for',
          completion:
            'they bend rather than see the one they love dragged into the light — you get your way, but you have made a bitter enemy and put an innocent in your debt of fear',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('intimidation'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: {
          drive: 'to take the surest path to the concession, whatever it costs an innocent who never chose this',
          toward: 'mark',
          shift: true,
        },
      },
      {
        step: {
          action: 'pledge-discretion',
          objective:
            'offer, gently, to keep their love a secret kept — and let the concession you came for follow from their gratitude',
          completion:
            'they grant the terms, relieved more than cowed; the beloved is never named aloud, and they know whom to thank',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('negotiation'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: {
          drive: 'to turn a secret into a kindness owed rather than a blade held over a heart',
          toward: 'mark',
          shift: true,
        },
      },
      {
        step: {
          action: 'keep-their-secret',
          objective:
            'leave the love unspoken, drag no innocent into the bargain, and win the terms on their merits alone',
          completion: 'you never breathe a word of whom they love, and carry the terms on honest argument alone',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'a heart left in peace, terms won clean',
            objective:
              'you won the accord without ever using the one they love against them — and earned a counterpart who will trust you hereafter',
          },
        },
        motivation: { drive: 'to be the sort who does not buy terms by holding a heart hostage', toward: 'mark' },
      },
    ],
  }),
]
