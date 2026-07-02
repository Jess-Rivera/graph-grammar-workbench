import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE ONE WHO CAME BEFORE — the dangerous place you are bound for already CLAIMED a predecessor: another hand
// tried this very thing and failed. Worldgen flags the target's LOCATION `priorAttempt` + a named `priorName`,
// the manner of their failure (`priorFate`), and what they left behind (`priorSign`). Their fate is a thing the
// player can USE:
//   • read the signs (insight) — study what befell them, and go in forewarned where they went in blind → rejoin.
//   • take up their cause (valor) — finish what they began AND bring out what is left of them, so they have a
//     grave at last where there was only a vanishing → rejoin (a concrete close: a name accounted for).
//   • heed the warning (decision) — what killed them gives you pause; turn back while you can → DIVERGE to a
//     wise-withdrawal ending (the prize unclaimed, but you are not the second to fall here).
// Matched on the `priorAttempt` flag, so it fires only on the rare primed run — and recontextualises the whole
// quest: you are not the first to come this way, and the last one did not come back.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'pd-the-one-before',
    title: 'The one who came before',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'The place already claimed a predecessor who tried this and failed. Read the signs they left (go in forewarned), take up their cause (finish it and give them a grave), or heed the warning and turn back. Matches a priorAttempt place.',
    prompt:
      'you are not the first to come this way — another tried it before you and did not come back, and the signs of their failure are here to read; what do you make of them?',
    match: {
      nodes: [{ id: 'place', label: 'Location', where: [{ key: 'priorAttempt', op: 'eq', value: true }] }],
    },
    about: { to: 'place', label: 'involves' },
    options: [
      {
        step: {
          action: 'read-the-signs',
          objective:
            'study what befell the one who came here before you — the signs they left — and go in forewarned where they went in blind',
          completion:
            'you read the manner of their undoing in what they left behind, and walk in knowing the trap that took them; their death buys your foreknowledge',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to learn from the one who failed here, and not die the way they did',
          toward: 'place',
        },
      },
      {
        step: {
          action: 'take-up-their-cause',
          objective:
            'finish what the one before you began, and bring out what is left of them — so there is a grave at last where there was only a vanishing',
          completion:
            'you see it through where they could not, and carry their remains back into the light; where there was a name that went into the dark and no more, there is an ending now, and a grave',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to give the dead the ending they were owed, and finish their unfinished work besides',
          toward: 'place',
          shift: true,
        },
      },
      {
        step: {
          action: 'heed-the-warning',
          objective:
            'what stopped the one before you gives you pause — turn back while you still can, and be not the second name carved at this threshold',
          completion: 'you read your own death plainly in theirs, and you do not follow them into it',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'wiser to live',
            objective:
              'you weigh the manner of their dying against the prize, and you turn back; the place keeps its dead and its secret, the commission goes unfilled — but you are not the second to fall here, and some nights that is the whole of wisdom',
          },
        },
        motivation: {
          drive: 'to count your own life worth more than a prize that has already killed a better hand than yours',
          toward: 'place',
          shift: true,
        },
      },
    ],
  }),
]
