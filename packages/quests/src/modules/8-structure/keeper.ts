import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE KEEPER OF THE PRIZE — a fetch retrieval is otherwise a quiet lift; sometimes the prize is KEPT, and a
// guardian stands over it (worldgen flags the target Item `guarded` + a `keeperKind`: a sworn warden, a stone
// sentinel, a beast that nests on it, a bound shade). Reaching it is then a confrontation, and how you take it
// past the keeper is the player's to choose:
//   • face the keeper (valor) — overcome it head-on and take the prize from the wreck of it → rejoin.
//   • outwit the keeper (wits) — find the flaw in its watch and lift the prize clean, never waking it → rejoin.
//   • snatch it and run (athletics) — do not try to beat it; grab the prize and flee a step ahead of its
//     reach → DIVERGE: you have it, but the keeper's wrath follows — a thing now hunting you for what you took.
// XOR with the perilous-prize twist (a prize bites OR is kept, not both), so the two stay distinct flavours.
// Matched on the `guarded` flag, so it fires only on the rare primed run — a real guarded retrieval, not every
// fetch. Rising stage, so the confrontation lands as you close on the prize, before the seizure is sealed.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'fk-the-keeper',
    title: 'A keeper stands over it',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    description:
      'The prize is kept — a guardian stands over it, and the retrieval is a confrontation. Overcome the keeper head-on, outwit its watch and lift the prize clean, or snatch it and run with the keeper’s wrath at your heels. Matches a prize set under a keeper.',
    prompt:
      'the prize is not lying unguarded — a keeper stands over it, and it will not be taken for the asking; how do you take it past them?',
    match: {
      nodes: [{ id: 'prize', label: 'Item', where: [{ key: 'guarded', op: 'eq', value: true }] }],
    },
    about: { to: 'prize', label: 'involves' },
    options: [
      {
        step: {
          action: 'face-the-keeper',
          objective: 'meet the keeper head-on and overcome it, and take the prize from the wreck of its watch',
          completion:
            'you best the keeper in a hard passage and take up the prize over its ruin — bloodied, but it is yours',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to take what you came for by meeting its keeper square, and not skulk for it',
          toward: 'prize',
        },
      },
      {
        step: {
          action: 'outwit-the-keeper',
          objective: 'study the keeper’s watch for the one flaw in it, and lift the prize clean without ever waking it',
          completion:
            'you find the gap in a watch that misses nothing else, and the prize is in your hands before the keeper knows it gone',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to beat the keeper by craft and leave it none the wiser, the cleaner victory',
          toward: 'prize',
          shift: true,
        },
      },
      {
        step: {
          action: 'snatch-and-run',
          objective: 'do not try to beat the keeper at all — grab the prize and flee a half-step ahead of its reach',
          completion:
            'you take it on the run and are gone before the keeper can close — you have the prize, but it has your scent now',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('athletics'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'taken, but the keeper’s wrath follows',
            objective:
              'you got clean away with the prize, but you neither bested nor fooled its keeper — and a thing that has kept it a lifetime is hunting you now for what you took, a reckoning still owed down the road',
          },
        },
        motivation: {
          drive: 'to take the prize and the risk of a hunter rather than chance the keeper head-on',
          toward: 'prize',
          shift: true,
        },
      },
    ],
  }),
]
