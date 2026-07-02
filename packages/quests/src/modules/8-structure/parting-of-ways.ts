import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE PARTING OF THE WAYS — survive is the most fixed-sequence archetype (a linear endure-the-ordeal arc with
// no real forks). Sometimes the killing country splits, and the way to the haven becomes a genuine road-choice
// with three very different ends (worldgen flags the haven `crossingFork`):
//   • the swift brutal way (constitution) — take the short road straight through the worst of it, and spend
//     yourself to reach the haven the faster → rejoin: you make it, wrung out, ahead of the cold.
//   • the long sure way (wits) — the longer road that gives the killing country less purchase, though it
//     grinds your stores down to nothing → rejoin: you reach it slower and emptier, but you reach it.
//   • turn back while you still can (decision) — accept the crossing cannot be made and retreat to the
//     safety behind you → DIVERGE: you turned back and LIVED — the goal unmet, the way left unconquered for
//     another season, but a live body is worth more than a frozen one a mile from shelter.
// Matched on the `crossingFork` flag, so it fires only on the rare primed run — a real parting of the ways,
// not every trek. Rising stage, so the choice lands mid-ordeal. Gives survive a fork and a varied end-state
// (made it the hard way / made it the slow way / turned back and lived) where it had a single straight line.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'sv-parting-of-the-ways',
    title: 'The killing country forks',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    description:
      'The way to the haven splits, and you must choose your road with the killing country at your back. Take the swift brutal way, the long sure way, or turn back while you still can and live. Matches a crossing primed to fork.',
    prompt:
      'the way ahead parts in two, and the killing country will not wait while you dither — which road do you take, or do you turn back at all?',
    match: {
      nodes: [{ id: 'haven', label: 'Location', where: [{ key: 'crossingFork', op: 'eq', value: true }] }],
    },
    about: { to: 'haven', label: 'at' },
    options: [
      {
        step: {
          action: 'the-swift-brutal-way',
          objective:
            'take the short road straight through the worst of it and spend yourself to reach the haven faster',
          completion:
            'you drive through the teeth of the killing country by the short way and reach the haven wrung out but ahead of the cold',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('constitution'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to take the fastest road out of the killing country and trust your body to bear it',
          toward: 'haven',
        },
      },
      {
        step: {
          action: 'the-long-sure-way',
          objective:
            'take the longer road that gives the killing country less purchase, though it grinds your stores to nothing',
          completion:
            'you take the long road and reach the haven slower and emptier than you set out, but you reach it whole',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to trade speed for the surer road and not stake everything on your body holding out',
          toward: 'haven',
          shift: true,
        },
      },
      {
        step: {
          action: 'turn-back-and-live',
          objective:
            'accept the crossing cannot be made this season and turn back to the safety behind you, the goal left unmet',
          completion:
            'you read the country true and turn back before it kills you — the way unconquered, but you walk out of it alive',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'turned back, and lived',
            objective:
              'you did not reach the haven and you did not chart the way — you turned back from a crossing that could not be made and lived to try it another season; a live body is worth more than a frozen one a mile short of shelter, and the killing country keeps its road yet',
          },
        },
        motivation: {
          drive: 'to know when a country cannot be beaten and choose your own life over a goal not worth dying for',
          toward: 'haven',
          shift: true,
        },
      },
    ],
  }),
]
