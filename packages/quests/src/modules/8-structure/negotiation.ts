import { lit } from 'graph-grammar'
import { matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// NEGOTIATION DEPTH — give the diplomacy archetype a real, coherent throughline instead of a string
// of loosely-tied obstacles. The two parties and their (often warring) factions are real world state;
// these beats build the parley around them:
//   • THE POSITION (inciting) — learn what the counterpart TRULY wants beneath their stated stance.
//   • THE SHAPE OF THE TALKS (rising) — choose your approach, which decides what kind of accord (if
//     any) you reach: press hard for a one-sided win, seek a fair compromise (→ the accord climax),
//     or find common ground for a lasting peace. Two of the three DIVERGE to their own end states.
//   • LEVERAGE THE SECRET (rising) — when the counterpart harbours a guilty secret, you hold a knife:
//     press it as blackmail (a fast, dirty win that DIVERGES), wield it quietly for a favourable deal,
//     or refuse to stoop to it. Fires only when the counterpart has a `guiltySecret`.
// Matched on the counterpart (role:counterpart), so they fire only for a real negotiation.
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'ng-the-position',
    title: 'Their real position',
    stage: 'inciting',
    uncapped: true,
    weight: 5,
    requires: ['Dialogue'],
    description:
      'Before the parley, learn what the counterpart truly wants beneath the stance they show — the lever any accord will turn on. Matches the counterpart of the negotiation.',
    step: {
      action: 'sound-out',
      objective: 'sound out what the counterpart really wants beneath the terms they state aloud',
      completion: 'you know the want behind their position — the ground any deal must stand on',
      interaction: 'dialogue',
    },
    match: {
      nodes: [{ id: 'counter', label: 'NPC', where: [{ key: 'role:counterpart', op: 'eq', value: true }] }],
    },
    links: [{ to: 'counter', label: 'involves' }],
    motivation: { drive: 'to find the real lever before sitting down to bargain', toward: 'counter' },
  }),

  branchMatchModule({
    key: 'ng-the-shape',
    title: 'The shape of the talks',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'How you carry the parley decides what accord you walk away with. Press hard for a one-sided win (and bank resentment), seek a fair compromise that holds, or find common ground for a true and lasting peace. Two paths fork to their own endings. Matches the counterpart.',
    prompt: 'how do you carry the parley?',
    match: {
      nodes: [{ id: 'counter', label: 'NPC', where: [{ key: 'role:counterpart', op: 'eq', value: true }] }],
    },
    about: { to: 'counter', label: 'involves' },
    options: [
      {
        step: {
          action: 'press-terms',
          objective: 'press hard and wring a one-sided accord out of the counterpart on your patron’s terms',
          completion: 'you take the terms — and the resentment that comes banked with them',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('coercion'), difficulty: lit('moderate') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'a hard accord, resentment banked',
            objective: 'your patron gets their terms, but the counterpart will remember being made to swallow them',
          },
        },
        motivation: {
          drive: 'to win every inch for your patron and let the other side stew',
          toward: 'counter',
          shift: true,
        },
      },
      {
        step: {
          action: 'seek-compromise',
          objective: 'seek the fair middle both sides can live with, and bring it to the table to be sealed',
          completion: 'a balanced accord takes shape — nothing won outright, nothing lost outright',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to find the deal that actually holds, not the one that merely wins', toward: 'counter' },
      },
      {
        step: {
          action: 'common-ground',
          objective: 'find the shared interest neither side will say aloud and build a true peace on it',
          completion: 'both sides see a future worth more than the quarrel — a peace that will last',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'a lasting peace',
            objective: 'the divide is truly closed; both sides walk away with something they call a win',
          },
        },
        motivation: { drive: 'to end the quarrel for good, not just paper over it', toward: 'counter', shift: true },
      },
    ],
  }),

  branchMatchModule({
    key: 'ng-leverage-the-secret',
    title: 'Leverage the secret',
    stage: 'rising',
    uncapped: true,
    weight: 7,
    requires: ['Dialogue'],
    description:
      'You have learned a guilty secret the counterpart would be ruined by — a knife you can hold to the parley. Press it as naked blackmail (a fast, dirty win), wield it quietly for a favourable deal, or refuse to stoop to it. Matches a counterpart who harbours a guilty secret.',
    prompt: 'you know a thing they would do anything to keep buried — do you turn it against them?',
    match: {
      nodes: [
        {
          id: 'counter',
          label: 'NPC',
          where: [
            { key: 'role:counterpart', op: 'eq', value: true },
            { key: 'guiltySecret', op: 'exists' },
          ],
        },
      ],
    },
    about: { to: 'counter', label: 'involves' },
    options: [
      {
        step: {
          action: 'press-the-secret',
          objective: 'lay the secret on the table and make plain what silence will cost — their concession, or ruin',
          completion: 'cornered by what you hold, they yield the terms — and a hatred that will keep',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('coercion'), difficulty: lit('moderate') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'terms wrung from a secret held over them',
            objective:
              'you got the accord by blackmail — your patron is served, but the counterpart is now an enemy who knows you will stoop to it',
          },
        },
        motivation: {
          drive: 'to take the win the fast, dirty way while you hold the knife',
          toward: 'counter',
          shift: true,
        },
      },
      {
        step: {
          action: 'wield-it-quietly',
          objective: 'let them understand, with nothing said aloud, that you know — and bend the deal your way',
          completion: 'the unspoken threat does the work; they deal, and favourably, to keep it unspoken',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to turn what you know into advantage without ever having to name it', toward: 'counter' },
      },
      {
        step: {
          action: 'keep-it-buried',
          objective: 'set the secret aside and win them on the merits — some advantages are not worth the taking',
          completion: 'you leave it unspoken and bargain straight; what you build will hold the better for it',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to be the kind that does not win by ruin', toward: 'counter' },
      },
    ],
  }),
]
