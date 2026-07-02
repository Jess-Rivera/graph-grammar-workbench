import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE QUARRY BOLTS — the slay/hunt climax otherwise reads flat ("defeat the marked foe"), because the
// fighting is off-screen. This puts a charged, now-or-never MOMENT at the brink: a DESPERATE quarry (one
// that is no legend — worldgen flags it) does not stand and die but breaks and RUNS for its life, and you
// get one chance to stop it. Real tension, real stakes, and a genuine FAILURE end-state — letting it go
// means the quarry LIVES, free, and has seen your face:
//   • run it down (athletics) — chase it to ground for the kill → rejoin (the climax lands).
//   • cut off its flight (wits) — anticipate the bolt-hole and head it off → rejoin.
//   • let it go (decision) — refuse to risk life and limb in a wild chase → DIVERGE: the quarry escapes,
//     alive and free, and it knows your face now — an ending where the deed is left undone.
// Matched on a `desperate` quarry, so it only ever fires on the rare primed run. Rising stage; the bolt
// happens as you corner it, before the final blow. Slay/hunt only.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'qb-the-quarry-bolts',
    title: 'The quarry breaks and runs',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Combat'],
    description:
      'Cornered at last, a desperate quarry does not fight to the death but bolts for freedom — a now-or-never moment. Run it down, cut off its flight, or let it go (and leave the deed undone). Matches a desperate quarry.',
    prompt: 'cornered at last, the quarry breaks and bolts for its life — this is your one chance to stop it',
    match: { nodes: [{ id: 'quarry', label: 'Foe', where: [{ key: 'desperate', op: 'eq', value: true }] }] },
    about: { to: 'quarry', label: 'involves' },
    options: [
      {
        step: {
          action: 'run-it-down',
          objective: 'go after it flat-out and run it to ground before it can lose you in the country ahead',
          completion: 'you run it down before it can vanish; there is no more running left in it',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('athletics'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to not let it slip the noose now, after all the road it took to corner it',
          toward: 'quarry',
        },
      },
      {
        step: {
          action: 'cut-off-its-flight',
          objective: 'do not chase blind — read where it must run and get there first to head it off',
          completion: 'you guess its bolt-hole right and are waiting when it gets there; it has nowhere left to go',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to out-think a frightened thing rather than out-run it', toward: 'quarry', shift: true },
      },
      {
        step: {
          action: 'let-it-go',
          objective: 'refuse to break your neck chasing it into the wild dark — let it run, this once',
          completion: 'you watch it go rather than risk life and limb in a blind chase after it',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the quarry escaped',
            objective: 'it is gone into the wild, alive and free — the deed left undone, and it has seen your face now',
          },
        },
        motivation: {
          drive: 'to weigh your own neck against a chase you might not win',
          toward: 'quarry',
          shift: true,
        },
      },
    ],
  }),
]
