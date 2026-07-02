import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE SPREADING BLIGHT — the quarry is not merely a killer but a SOURCE: a rot/murrain/fever festering out of
// its lair that, left unchecked, would creep down the roads to the very settlement that commissioned the hunt.
// Worldgen flags such a quarry `blightSource` + a `blightKind` + the threatened home's name (`blightThreatens`).
// Reaching it forces a choice about the SOURCE, not just the beast:
//   • purge it (valor) — burn out the rot at its root with the thing that bred it; the home is spared → rejoin.
//   • study it (insight) — take more than a carcass: the nature of the blight, so the home can be warded
//     against its like hereafter → rejoin (a concrete gain of lore, not just a kill).
//   • HARVEST the taint (a dark choice) — a measure of the tainted essence is worth a slow fortune to the wrong
//     buyer; take it and leave the source festering → DIVERGE to a failure ending: the rot you left reaches the
//     homes downwind and their folk are stricken — a plague loosed for coin.
// Matched on the `blightSource` flag, so it fires only on the rare primed slay/hunt. Concrete INTER-PLACE stake
// (the choice decides whether a named real settlement is spared or stricken), player expression, and a genuine
// dark ending — breadth, not length.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'bl-the-festering-source',
    title: 'The festering source',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Dialogue'],
    description:
      'The quarry fouls the land around its lair with a blight that would reach the home that hired you. Burn out the source, study it to ward against its like, or harvest the taint for coin and loose it on the home. Matches a blightSource quarry.',
    prompt:
      'the rot festering out of the lair is no natural sickness — the thing you came for is its source, and the road it spreads down runs to the very folk who hired you; what do you do with the source?',
    match: {
      nodes: [{ id: 'foe', label: 'Foe', where: [{ key: 'blightSource', op: 'eq', value: true }] }],
    },
    about: { to: 'foe', label: 'involves' },
    options: [
      {
        step: {
          action: 'purge-the-blight',
          objective:
            'burn out the source at its root — end the beast and the rot together, before either reaches the home',
          completion:
            'you put the thing down and give its lair to the fire, and the blight dies with it; the settlement that hired you never learns how close the rot came to its wells',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to end the rot here, at its root, before it can reach the folk who sent you',
          toward: 'foe',
        },
      },
      {
        step: {
          action: 'study-the-blight',
          objective:
            'before you put it down, learn the nature of the rot — what feeds it and what stops it — so the home it threatened can be warded against its like',
          completion:
            'you take more from this than a carcass: you carry back the knowing of the blight — its cause, its course, its cure — and the home is the safer for it ever after',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to leave the place better warded than you found it, not merely rid of one beast',
          toward: 'foe',
        },
      },
      {
        step: {
          action: 'harvest-the-taint',
          objective:
            'take a measure of the tainted essence — worth a slow fortune to the wrong buyer — and leave the source to fester',
          completion:
            'you draw off a measure of the tainted essence into a sealed flask and turn your back on the source, still festering, the weight in your pack already promising coin',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the blight loosed for coin',
            objective:
              'you walk away richer, the tainted essence sealed in your pack — and the rot you left unburned creeps on down the roads to the home that hired you; its folk are stricken now, and the weight in your purse is the price of them',
          },
        },
        motivation: {
          drive: 'to put a fortune in hand ahead of a town full of strangers you will never have to look at',
          toward: 'foe',
          shift: true,
        },
      },
    ],
  }),
]
