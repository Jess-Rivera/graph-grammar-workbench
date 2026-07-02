import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE SIEGE DILEMMA — sometimes the defence is DESPERATE: the host too strong, the walls too thin, and the
// place may simply not stand (worldgen flags the defended place `desperateDefense`). That turns the hold into
// a real choice with three very different ends, the player's to make as the assault crests:
//   • hold to the last (valor) — set your teeth and hold the line whatever it costs → rejoin: the place
//     stands, against the odds, and the cost is paid in full.
//   • fall back and evacuate (decision) — the walls cannot hold; get the folk out while there is time and
//     yield the place → DIVERGE: a real, varied end — the place is LOST, but its people live, which is more
//     than holding a graveyard would have bought.
//   • sally out and break them (wits) — do not wait to be ground down; throw open the gates and hit the host
//     unready, a desperate gambit → DIVERGE: the siege is broken by sheer daring, the host scattered.
// Matched on the `desperateDefense` flag, so it fires only on the rare primed run — a genuine all-or-nothing
// stand, not every defence. Rising stage, so the choice lands as the assault crests, before the last wave is
// resolved. Gives defend three distinct outcomes (held / lost-but-folk-saved / siege-broken) where a plain
// defence has one — the structural variety a hold-the-walls quest otherwise lacks.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'df-the-siege-dilemma',
    title: 'The place may not stand',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Combat'],
    description:
      'The defence is desperate — the host too strong, the walls too thin. Hold to the last, fall back and evacuate the folk (yielding the place), or sally out in a desperate gambit to break the siege. Matches a place primed for a desperate defence.',
    prompt: 'the walls will not hold and you both know it — the place may fall this day; how do you meet it?',
    match: {
      nodes: [
        {
          id: 'place',
          label: 'Location',
          where: [
            { key: 'role:protected', op: 'eq', value: true },
            { key: 'desperateDefense', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'hold-to-the-last',
          objective:
            'set your teeth at the breach and hold the line whatever it costs, and let the place stand or fall on it',
          completion:
            'you hold against everything they throw, and the place stands when the host finally breaks — the cost paid in full',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to hold what you were set to hold, and not be the one who gave the place up',
          toward: 'place',
        },
      },
      {
        step: {
          action: 'fall-back-and-evacuate',
          objective:
            'accept the walls cannot hold and get the folk out while there is still time, yielding the place to save its people',
          completion:
            'you give up the stones to save the souls — the place is lost, but you led its people out alive, and that is the victory you could win',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the place is lost, but its people live',
            objective:
              'you could not hold the walls, but you got the folk out before they fell — the place is taken, yet not one soul you were charged with was left to the host; a graveyard held would have been the worse defeat',
          },
        },
        motivation: {
          drive: 'to weigh the lives of the folk over the holding of mere stones when both cannot be saved',
          toward: 'place',
          shift: true,
        },
      },
      {
        step: {
          action: 'sally-out-and-break-them',
          objective:
            'do not wait to be ground down — throw the gates open and hit the host unready, and stake everything on one stroke',
          completion:
            'you sally out into a host that never looked for it, and the sheer madness of it scatters them — the siege broken by daring alone',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'the siege broken by daring',
            objective:
              'you did not hold and you did not flee — you broke the siege with a sally no sane commander would have ordered, and the host is scattered to the wind, the place not just held but the besiegers undone',
          },
        },
        motivation: {
          drive: 'to seize the one bold stroke that wins outright rather than be slowly ground down behind the walls',
          toward: 'place',
          shift: true,
        },
      },
    ],
  }),
]
