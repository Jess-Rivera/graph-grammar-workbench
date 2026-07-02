import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE DEEP STIRS — explore's discovery moment, made a THRILL instead of a survey. When the unknown place a
// quest seeks is a true deep (worldgen flags it `deepPeril` + a kind-matched `deepPerilKind`: the dark that
// drinks your torch, a thinning air over a killing drop, a closing mist on shifting ground), reaching its
// inmost reach is a point of no return — the way behind stops being sure and the place makes its strangeness
// felt. The choice at the brink is the player's:
//   • press deeper (valor) — go on into the genuinely unknown regardless → rejoin, the discovery yours.
//   • read the signs (wits) — mark the way, heed the wrongness, advance without waking what sleeps → rejoin.
//   • withdraw with your life (DIVERGE) — the deep is turning against you; pull back now, the heart of it
//     unplumbed → its own ending: you came out alive, but the place kept its secret for another to find.
// Matched on the target carrying the `deepPeril` flag, so it fires only on the rare primed run — a specific
// dread that fits exactly what this place is. Distinct from the CATASTROPHE branch (the place destroys
// itself) and the OTHERWORLDLY BARGAIN (a presence deals with you): this is the dread of the unknown deep.
// Rising stage: the dread strikes as you close on the discovery, forcing the choice before the find is sealed.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'xp-the-deep-stirs',
    title: 'The deep stirs',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    description:
      'At the threshold of the inmost reach the unknown deep makes its strangeness felt and the way out stops being sure — press on into it, advance by reading the signs, or withdraw with your life and leave it unplumbed. Matches a discovery primed as a place of depth and dread.',
    prompt:
      'you stand at the brink of the inmost reach, where none living have gone and the way behind is no longer sure — how do you go on?',
    match: { nodes: [{ id: 'deep', label: 'Location', where: [{ key: 'deepPeril', op: 'eq', value: true }] }] },
    about: { to: 'deep', label: 'at' },
    options: [
      {
        step: {
          action: 'press-into-the-deep',
          objective: 'go on into the genuinely unknown, whatever waits, and reach the heart of the place',
          completion: 'you go where none living have gone and come to the heart of it — the discovery is yours',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to be the one who goes all the way down and sees what no one has lived to tell',
          toward: 'deep',
          shift: true,
        },
      },
      {
        step: {
          action: 'read-the-deep',
          objective: 'mark every turn of the way, heed the wrongness, and advance without waking what sleeps here',
          completion: 'you move slow and certain, reading the place as you go, and reach the heart of it whole',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to win the deep by craft and care rather than throw your life at it',
          toward: 'deep',
        },
      },
      {
        step: {
          action: 'withdraw-from-the-deep',
          objective: 'the place is turning against you — pull back now, with your life and the little you have seen',
          completion:
            'you turn back from the brink while you still can; you came out alive, but the heart of the deep stays unplumbed',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the deep kept its secret',
            objective:
              'you came out of it alive, which is more than the place meant to allow — but its heart stays unplumbed, left for some other soul to dare',
          },
        },
        motivation: {
          drive: 'to know when a place will kill you, and to live rather than feed it your bones',
          toward: 'deep',
          shift: true,
        },
      },
    ],
  }),
]
