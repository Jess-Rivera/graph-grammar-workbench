import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE DEFECTOR — the inverse of the planted traitor (tc-the-turn): instead of a friend who betrays you, an
// ENEMY who would join you. Worldgen sometimes flags one of the rival-faction operatives set against you
// `disaffected` + a `disaffectReason` (passed over for command, sick of the bloodshed, a grudge against their
// own captain, owed back-pay, kin their own side killed) — a foe ripe to turn. They put out a feeler, and
// what you make of it is yours:
//   • win them over (presence) — turn them fully to your side; they come over, fight for you, and their bloc
//     is the weaker for losing them → rejoin: an enemy made an ally, and a hole torn in the other side.
//   • use them once (insight) — do not trust a turncoat as a true ally, but spend them for one betrayal — a
//     gate left open, a watch drawn off, the thing they know — then part → rejoin: an edge bought cheap.
//   • refuse them (decision) — turn them away; one who would sell out their own side would sell out yours →
//     rejoin: no turncoat at your back, whatever it cost to pass them up.
// Matched on the `disaffected` flag, so it fires only on the rare primed run — a real foe ripe to turn, not
// every rival operative. Rich NPC interaction (a named enemy with a reason of their own), the player's to use.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'tr-the-defector',
    title: 'A foe who would turn',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'One of the rival operatives set against you is sick of their masters and ripe to turn. Win them over to your side, use them for a single betrayal, or refuse the turncoat. Matches a disaffected adversary.',
    prompt:
      'one of the other side puts out a quiet feeler — they are done with their masters and would turn; what do you make of the offer?',
    match: {
      nodes: [
        {
          id: 'foe',
          label: 'NPC',
          where: [
            { key: 'adversary', op: 'eq', value: true },
            { key: 'disaffected', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'foe', label: 'involves' },
    options: [
      {
        step: {
          action: 'win-the-defector-over',
          objective: 'turn them fully to your side — take them on as your own and leave a hole in the ranks they left',
          completion:
            'they come over for good and turn their coat in earnest; you gain a hand who knows the other side from the inside, and their old bloc is the weaker for the losing of them',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to make an ally of an enemy and tear a hole in the other side by doing it',
          toward: 'foe',
          shift: true,
        },
      },
      {
        step: {
          action: 'use-the-defector-once',
          objective:
            'do not trust them as a true ally, but spend them for a single betrayal — a gate left open, a watch drawn off — and then part',
          completion:
            'you use them for the one thing they can give — an opening, a name, a turned back at the right moment — and let them go their way; an edge bought cheap, owing them nothing after',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to take the one advantage a turncoat is worth without trusting them an inch further',
          toward: 'foe',
        },
      },
      {
        step: {
          action: 'refuse-the-turncoat',
          objective: 'turn them away — one who would sell out their own side would as soon sell out yours',
          completion:
            'you send them off with nothing; you would sooner face an honest enemy than trust a turncoat at your back',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to keep no turncoat at your back, whatever edge it costs you to pass them up',
          toward: 'foe',
        },
      },
    ],
  }),
]
