import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE LEGEND — rarely a slay/hunt quarry is no ordinary monster but a creature of dread RENOWN, flagged
// `legendary` by worldgen and carrying a specific `legend` deed (slain a dozen, razed a village, cursed
// against steel). The deed makes this exact quarry SPECIFIC — its reputation precedes it, and the player
// chooses HOW to meet a legend before the killing blow:
//   • study the legend   → learn how its past victims died and find the chink in the tale (insight)
//   • challenge it openly → meet it head-on, for the song that follows (valor)
//   • lay a snare for it  → the only way to take a thing that has killed a dozen is to never face it fair (wits)
// All three REJOIN the spine — this is the approach to the kill, not the kill itself, so it layers onto the
// climax rather than forking it. (Complements wq-worthy-quarry, the kill-moment choice for an intelligent
// quarry; this is gated on renown, not wits, so the two seldom both fire.) Rare — most quarries are plain
// beasts. Slay/hunt only; matched on the high-threat quarry carrying the `legendary` flag.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'lf-the-legend',
    title: 'A quarry of dread renown',
    stage: 'rising',
    // Uncapped: when the quarry is a genuine legend, sizing up how to face it IS the heart of the hunt —
    // let it through the rising fill-cap. Already rare (gated on the seldom-set `legendary` flag).
    uncapped: true,
    weight: 8,
    requires: ['Combat'],
    description:
      'The quarry is no common beast but a creature of terrible renown, its deeds sung in fear — so the hunt becomes a reckoning with a legend, and how you choose to meet it is half the tale. Matches a legendary high-threat quarry.',
    prompt: 'this is no common beast but a legend whose deeds are sung in dread — how do you mean to face it?',
    match: {
      nodes: [
        {
          id: 'quarry',
          label: 'Foe',
          where: [
            { key: 'threat', op: 'eq', value: 'high' },
            { key: 'legendary', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'quarry', label: 'involves' },
    options: [
      {
        step: {
          action: 'study-the-legend',
          objective:
            'before you go near it, learn the legend cold — how its past victims died, what it fears, where the tale leaves a chink',
          completion:
            'you go in knowing the thing better than it knows itself — its renown turned into a map of its undoing',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('moderate') }, edge: 'check' },
        motivation: {
          drive: 'to beat the legend with knowledge, not luck — to know the thing before you ever raise a blade to it',
          toward: 'quarry',
        },
      },
      {
        step: {
          action: 'challenge-it-openly',
          objective:
            'send it word and meet it head-on, in the open, as one name against another — and let the song fall where it will',
          completion: 'you face the legend fair and unafraid; whatever follows, they will sing that you did not flinch',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to answer a legend with a legend’s nerve — to be the one who met it and did not run',
          toward: 'quarry',
          shift: true,
        },
      },
      {
        step: {
          action: 'lay-a-snare-for-it',
          objective:
            'never face it fair — the only way to take a thing that has killed a dozen is on ground of your choosing, in a trap it cannot read',
          completion:
            'you take the legend by guile, not by daring; let the songs call it cunning — it is alive that matters',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to outthink a thing that has out-fought everyone before you — to win ugly and live',
          toward: 'quarry',
          shift: true,
        },
      },
    ],
  }),
]
