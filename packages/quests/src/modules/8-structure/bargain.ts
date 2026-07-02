import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE OTHERWORLDLY BARGAIN — the one supernatural seam in an otherwise grounded world. When the goal sits
// in a wild, ruined, or watery place, worldgen sometimes seats a thing older than the realm there
// (`numinous` + a being/boon/price matched to the place). It bars the way and names its price — and how
// you answer is pure expression, with three very different costs and after-tastes:
//   • accept the bargain  — take the boon and bind yourself to the price (you go on stronger, but owing).
//   • refuse it           — keep yourself unbound and walk on, the harder road but a clean soul.
//   • outwit it (wits)    — try to take the boon and give nothing → DIVERGE: you cheat a power older than
//                           the realm, and such things do not forget who cheated them — its own ending.
// Matched on the destination carrying the `numinous` flag, so it only ever appears on the rare primed
// run at a place whose nature fits. Rising stage (the presence is met on the approach, before the deed).
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'ot-the-otherworldly-bargain',
    title: 'The thing that waits',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    description:
      'A presence older than the realm waits at the wild/ruined/watery destination and offers a boon for a price. Take the bargain and owe it, refuse and walk on unbound, or try to cheat it (and be remembered). Matches a numinous destination.',
    prompt: 'a thing older than the realm bars the way and names its price — how do you answer it?',
    match: { nodes: [{ id: 'place', label: 'Location', where: [{ key: 'numinous', op: 'eq', value: true }] }] },
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'accept-the-bargain',
          objective: 'take what it offers and bind yourself to its price — go on stronger, and owing',
          completion:
            'you strike the bargain; the boon is yours, and so is the debt, riding you now like a second shadow',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to take every edge offered for the trial ahead, and reckon the price when it comes due',
          toward: 'place',
          shift: true,
        },
      },
      {
        step: {
          action: 'refuse-the-bargain',
          objective: 'refuse it outright and walk on unbound — the harder road, but nothing of yours pledged to it',
          completion:
            'you turn the offer down and pass by; whatever waits ahead, you face it owing nothing to anything',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to owe such a thing nothing, whatever it would cost you to take its help',
          toward: 'place',
        },
      },
      {
        step: {
          action: 'outwit-the-spirit',
          objective: 'try to take the boon and give nothing — cheat a thing older than the realm at its own bargain',
          completion:
            'you twist the words and slip the price — for now; but it knows your face, and such things keep accounts',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'you cheated a power older than the realm',
            objective:
              'you got the boon for nothing and lived — but it remembers, and one day it will come to collect what it is owed',
          },
        },
        motivation: {
          drive: 'to take the gift and keep the price, and gamble that you are cleverer than a god',
          toward: 'place',
          shift: true,
        },
      },
    ],
  }),
]
