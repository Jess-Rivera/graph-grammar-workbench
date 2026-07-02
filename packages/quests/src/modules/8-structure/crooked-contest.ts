import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE FIX IS IN — a compete quest otherwise reduces the contest to one flat line ("win the contest"). When
// worldgen flags the prize `crookedContest` (the contest is RIGGED against you — bought judges, a fouling
// favourite, a stacked draw, a bought crowd), this turns the decisive contest into intrigue with a real
// choice of how you answer corruption:
//   • expose the fix (insight) — lay it bare before the crowd; you win clean AND the riggers are disgraced.
//   • beat it anyway (valor) — give them no excuse, win so plainly the fix cannot save them.
//   • out-cheat them (larceny) — play their own crooked game better than they do (you win, but dirty).
//   • walk out and expose it (decision) — refuse to dignify a fixed game → DIVERGE: you forfeit the prize,
//     but the corruption is dragged into the light and the riggers ruined — a principled loss.
// Matched on the rare `crookedContest` flag. Compete only; rising (the rigging bites as the contest peaks).
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'cc-the-fix-is-in',
    title: 'The fix is in',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Speech'],
    description:
      'The contest is rigged against you. Expose the fix before the crowd (and disgrace the riggers), beat it on sheer merit, out-cheat the cheats, or refuse a fixed game and walk out exposing it. Matches a contest flagged crooked.',
    prompt: 'word reaches you that the contest is fixed against you — the game is crooked. How do you answer it?',
    match: {
      nodes: [{ id: 'prize', label: 'Item', where: [{ key: 'crookedContest', op: 'eq', value: true }] }],
    },
    about: { to: 'prize', label: 'targets' },
    options: [
      {
        step: {
          action: 'expose-the-fix',
          objective: 'gather the proof of the rigging and lay it bare before the crowd before the contest is decided',
          completion: 'the fix is exposed before all; the riggers are disgraced and the contest is yours by right',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to win the right way and drag the cheats into the light doing it',
          toward: 'prize',
          shift: true,
        },
      },
      {
        step: {
          action: 'beat-it-anyway',
          objective: 'give the fix nothing to work with — win so plainly that no bought judge or foul can deny it',
          completion: 'you win by a margin no rigging can argue away; the fix is left useless',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to answer a stacked game with sheer undeniable merit', toward: 'prize' },
      },
      {
        step: {
          action: 'out-cheat-them',
          objective: 'meet crooked with crooked — work the same fix back on them and win their rigged game outright',
          completion: 'you play their crooked game better than they do and take the prize by their own foul means',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('larceny'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to win by any means a fixed game leaves you, and not be the only honest fool',
          toward: 'prize',
          shift: true,
        },
      },
      {
        step: {
          action: 'walk-out-and-expose',
          objective:
            'refuse to dignify a rigged contest at all — walk out, and drag the corruption into the open as you go',
          completion:
            'you quit the fixed game and lay the rigging bare; the prize is lost, but the riggers are ruined for it',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'a fixed game refused',
            objective:
              'you forfeited the prize rather than play a rigged contest — but the corruption is in the open now, and those who ran it are ruined',
          },
        },
        motivation: { drive: 'to refuse a crooked game on principle, prize or no', toward: 'prize', shift: true },
      },
    ],
  }),
]
