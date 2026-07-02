import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// WORLD EVENTS — the quest sometimes unfolds against a notable STATE OF THE WORLD: the home settlement
// is gripped by a festival, a plague, or an ill omen (worldgen flags it rarely). Each is its own rare,
// specific, player-expressive beat that colours the SAME quest very differently depending on what the
// world happens to be doing — breadth of possibility, not length. All rising-stage scene-setters whose
// options rejoin the spine (they flavour and give an edge, they don't fork the ending). Matched on the
// home settlement carrying the matching `worldEvent`.
const home = (event: string) => ({
  nodes: [
    {
      id: 'place',
      label: 'Location' as const,
      where: [
        { key: 'role:home', op: 'eq' as const, value: true },
        { key: 'worldEvent', op: 'eq' as const, value: event },
      ],
    },
  ],
})

export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'wc-festival',
    title: 'A festival in full cry',
    stage: 'rising',
    uncapped: true,
    weight: 6,
    description:
      'The home settlement is mid-festival — thronged, loud, drunk. Slip through the crowd unseen, work the revel for word and contacts, or press on past it. Matches a home settlement gripped by a festival.',
    prompt: 'the place is given over to a feast-day fair — how do you use (or escape) the throng?',
    match: home('festival'),
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'slip-the-crowd',
          objective: 'lose yourself in the press of the fair and set out unseen, no one the wiser',
          completion: 'the crowd swallows you; you are away clean, marked by none',
          interaction: 'stealth',
        },
        motivation: { drive: 'to turn the throng into cover and leave without a witness', toward: 'place' },
      },
      {
        step: {
          action: 'work-the-revel',
          objective: 'work the loosened tongues of the festival for word that bears on the road ahead',
          completion: 'drink and revelry loosen tongues; you leave with a lead you would not have had sober',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to let a feast-day’s loose talk give you the edge', toward: 'place' },
      },
      {
        step: {
          action: 'press-past-the-fair',
          objective: 'pay the merriment no mind and set straight out on the work',
          completion: 'you leave the fair to its noise and take to the road',
          interaction: 'travel',
        },
        motivation: { drive: 'to keep your mind on the task while others make merry', toward: 'place' },
      },
    ],
  }),

  branchMatchModule({
    key: 'wc-plague',
    title: 'A plague in the streets',
    stage: 'rising',
    uncapped: true,
    weight: 6,
    description:
      'A sickness is loose in the home settlement, the gates watched and the dying carted out. Skirt it the long way, brave the stricken quarter for speed, or stop to lend aid. Matches a home settlement gripped by a plague.',
    prompt: 'a sickness has the place in its grip — how do you get clear of it?',
    match: home('plague'),
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'skirt-the-sickness',
          objective:
            'take the long way round the stricken streets and the watched gates, and keep your distance from it',
          completion: 'you give the pest-house quarters a wide berth — slower, but you carry nothing away with you',
          interaction: 'travel',
        },
        motivation: { drive: 'to take no chances with a thing that spreads', toward: 'place' },
      },
      {
        step: {
          action: 'brave-the-streets',
          objective: 'cut straight through the stricken quarter to save the time the long way round would cost',
          completion: 'you push through the sick streets and out the far side — fast, and you can only hope, untouched',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('constitution'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to buy back time by braving what others flee', toward: 'place', shift: true },
      },
      {
        step: {
          action: 'lend-aid-to-the-sick',
          objective:
            'stop to do what little you can for the stricken before you go — fetch water, bear the fallen, ease a passing',
          completion: 'you give some hours to the sick; word of it goes ahead of you, and the place thinks well of you',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to not pass the suffering by when you could ease it', toward: 'place', shift: true },
      },
    ],
  }),

  branchMatchModule({
    key: 'wc-ill-omen',
    title: 'An ill omen over the land',
    stage: 'rising',
    uncapped: true,
    weight: 6,
    description:
      'A blood moon hangs over the home settlement and folk read dread portents in it. Heed it and go warily, consult an augur for a true reading, or defy the superstition and press on. Matches a home settlement under an ill omen.',
    prompt: 'a blood moon hangs over the land and the folk are afraid — do you heed the omen?',
    match: home('omen'),
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'heed-the-omen',
          objective: 'take the portent as the warning the folk believe it to be, and go into the work doubly wary',
          completion: 'you set out braced for the worst the omen foretells — careful, watchful, slow to trust',
          interaction: 'decision',
        },
        motivation: { drive: 'to give the old dread its due rather than scorn it and be sorry', toward: 'place' },
      },
      {
        step: {
          action: 'consult-an-augur',
          objective: 'seek out one who reads the sky and wring a true sign out of the portent before you go',
          completion: 'the augur reads the blood moon for you; you leave knowing what to fear, and when',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: { drive: 'to turn a vague dread into knowledge you can act on', toward: 'place', shift: true },
      },
      {
        step: {
          action: 'defy-the-omen',
          objective: 'pay the blood moon no mind, call it sky and superstition, and set out as on any other night',
          completion: 'you scorn the portent and go; whether that is courage or folly, the night will tell',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to be ruled by the task, not by what frightened folk see in the moon',
          toward: 'place',
          shift: true,
        },
      },
    ],
  }),
]
