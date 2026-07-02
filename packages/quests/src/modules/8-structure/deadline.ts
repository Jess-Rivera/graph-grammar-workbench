import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE CLOCK — a rescue against a deadline. The captive's peril sometimes has an HOUR: a fate that
// falls (put to the sword by dawn, given to the bog at the dark of the moon) if they are not reached in
// time. Worldgen stamps `doom`/`doomFate`/`doomWhen` on the captive (and, on a rare tail, `doomFalls`
// — the clock genuinely against you). These beats turn that clock into play:
//
//   • RACE THE CLOCK (rising) — when there is time, but not much. How do you spend it? Burn yourselves
//     on a punishing pace, gamble on a faster but dangerous way, or hold steady and trust your speed.
//   • TOO LATE? (rising) — on the doomed tail, the hour is all but gone. Refuse it and drive on praying
//     you are in time (rejoin — you may yet make it), or accept you are too late: bring them home for
//     burial and turn the quest to vengeance, or salvage what they died to keep from their captors.
//     Two genuine FAILURE endings — the rescue that did not arrive in time, with the story going on.
//
// Rescue-only, probabilistic, grounded in the named fate. Adds urgency (excitement) and, rarely, a real
// cost: not every clock is beaten.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'tc-race-the-clock',
    title: 'Race the clock',
    stage: 'rising',
    requires: ['SkillCheck'],
    uncapped: true, // gated by a seeded deadline — don't let the rising cap starve the race out
    weight: 7,
    description:
      'The captive has an hour their fate falls at, and the road is long. With time short but not yet gone, choose how to spend it: burn yourselves on a punishing pace, gamble on a faster and more dangerous way, or hold a hard, steady pace and trust your speed. Matches a captive under a deadline that has not yet run out.',
    prompt: 'the hour their fate falls at is coming on, and the road is long — how do you race it?',
    match: {
      nodes: [
        {
          id: 'captive',
          label: 'NPC',
          where: [
            { key: 'role:captive', op: 'eq', value: true },
            { key: 'doom', op: 'eq', value: true },
            { key: 'doomFalls', op: 'absent' },
          ],
        },
      ],
    },
    about: { to: 'captive', label: 'involves' },
    options: [
      {
        step: {
          action: 'punishing-pace',
          objective: 'drive the party at a punishing pace, spending your own strength to buy back the hours',
          completion: 'you reach them spent but in time — the pace cost you, but the clock did not win',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('endurance'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to spend your own strength rather than let the hour spend them', toward: 'captive' },
      },
      {
        step: {
          action: 'risky-shortcut',
          objective: 'gamble on a faster, more dangerous way — a road others shun — to cut the clock down',
          completion: 'the dangerous way pays off; you come out ahead of the hour, if shaken',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to trade safety for speed when speed is what they have left',
          toward: 'captive',
          shift: true,
        },
      },
      {
        step: {
          action: 'steady-pace',
          objective: 'hold a hard but steady pace and trust it will be enough — no heroics, no wasted strength',
          completion: 'you keep the pace and make the hour with a sliver to spare',
          interaction: 'decision',
        },
        motivation: { drive: 'to keep your heads and not throw away the rescue in a panic', toward: 'captive' },
      },
    ],
  }),

  branchMatchModule({
    key: 'tc-too-late',
    title: 'Too late?',
    stage: 'rising',
    requires: ['Dialogue'],
    uncapped: true,
    weight: 9,
    description:
      'The hour is all but gone and the road is not yet run. Refuse to believe it and drive on, praying you are in time — or accept you are too late: bring the captive home for burial and turn this into a reckoning on their captors, or salvage what they died to keep. The failure tail of a deadline rescue — the clock that beat you, with the story going on.',
    prompt: 'the hour has all but fallen and you are not there yet — do you still believe you can make it?',
    match: {
      nodes: [
        {
          id: 'captive',
          label: 'NPC',
          where: [
            { key: 'role:captive', op: 'eq', value: true },
            { key: 'doomFalls', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'captive', label: 'involves' },
    options: [
      {
        step: {
          action: 'drive-on',
          objective: 'refuse to believe it is over — drive on through the dark and pray you are in time',
          completion: 'you will not stop short; whatever waits at the end, you will reach it',
          interaction: 'decision',
        },
        motivation: { drive: 'to refuse the hour the last word while breath is still in you', toward: 'captive' },
      },
      {
        step: {
          action: 'too-late-avenge',
          objective: 'arrive to find the hour fell first — and turn grief into a reckoning on the ones who did it',
          completion: 'you are too late to save them; you bring them home, and you do not bring it alone',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'arrived too late — a reckoning begun',
            objective: 'the captive is lost, but their captors will answer for the hour they could not give back',
          },
        },
        motivation: {
          drive: 'to make the ones who ran out their clock pay it back in full',
          toward: 'captive',
          shift: true,
        },
      },
      {
        step: {
          action: 'too-late-salvage',
          objective: 'too late to save them — but not too late to carry out what they died to keep from their captors',
          completion: 'the rescue failed; the thing they would not give up, you carry out in their stead',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'too late, but not for nothing',
            objective: 'the captive is lost, yet what they guarded with their life does not fall into the wrong hands',
          },
        },
        motivation: {
          drive: 'to see their last stand was not for nothing, though they paid for it',
          toward: 'captive',
          shift: true,
        },
      },
    ],
  }),
]
