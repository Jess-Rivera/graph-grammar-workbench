import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE STRICKEN CAPTIVE — a SECOND clock on a rescue: the one you came for is failing from a wound gone
// bad, a slow poison, a gaol-fever, a wasting curse (worldgen flagged them `afflicted`). Cutting them
// free is only half of it — now you must save them before the affliction finishes what the captors
// could not. How you try is a real expression, with a tragic edge if the means fail you:
//   • RACE THEM TO A HEALER (decision) — bear them home/to aid before it takes them (rejoin: in time).
//   • TEND THEM YOURSELF (constitution check) — staunch the wound, draw the poison, break the fever on
//     the road (rejoin: saved by your own hand, the harder way).
//   • A DESPERATE REMEDY (luck check, DIVERGE) — nothing else will serve; you gamble on an untried cure,
//     and whether it held, only time will tell (its own uncertain ending).
// Falling stage (after the freeing); rescue only; composes with the deadline into a DOUBLE race.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'ac-save-the-stricken',
    title: 'The stricken captive',
    stage: 'falling',
    uncapped: true,
    weight: 9,
    description:
      'The captive is freed but failing — a wound gone bad, a slow poison, a fever, a wasting curse. Race them to a healer, tend them yourself on the road, or gamble on a desperate untried remedy. Matches the afflicted captive worldgen marked.',
    prompt: 'they are free — but they are dying in your arms of what the captors left in them; how do you save them?',
    match: {
      nodes: [
        {
          id: 'captive',
          label: 'NPC',
          where: [
            { key: 'role:captive', op: 'eq', value: true },
            { key: 'afflicted', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'captive', label: 'involves' },
    options: [
      {
        step: {
          action: 'race-to-a-healer',
          objective: 'bear them swiftly to a healer who can treat what ails them, before it is too late',
          completion: 'you get them to aid in time; the affliction is caught and turned back',
          interaction: 'decision',
        },
        motivation: { drive: 'to put them in better hands than yours while there is still time', toward: 'captive' },
      },
      {
        step: {
          action: 'tend-them-yourself',
          objective: 'no healer near — staunch the wound, draw the poison, or break the fever yourself, on the road',
          completion: 'by your own hand and hard knowledge, you bring them back from the edge',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('constitution'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to trust your own hands rather than a road they may not survive', toward: 'captive' },
      },
      {
        step: {
          action: 'desperate-remedy',
          objective: 'nothing sure will serve in time — gamble everything on an untried, dangerous remedy',
          completion: 'you force the desperate cure on them and can only wait',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('luck'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'a desperate remedy',
            objective:
              'you gambled their life on a cure no one had tried — you freed them from the captors; whether you freed them from the affliction, only time will tell',
          },
        },
        motivation: {
          drive: 'to chance everything on the one slim hope left rather than watch them slip away',
          toward: 'captive',
          shift: true,
        },
      },
    ],
  }),
]
