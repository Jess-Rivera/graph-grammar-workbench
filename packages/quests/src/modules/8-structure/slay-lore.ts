import { lit } from 'graph-grammar'
import { matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// SLAY/HUNT DEPTH — a slay quest's drama is rightly the confrontation, but the road to it need not
// be a bare march. These optional beats give the beast a NATURE and a fight with TEXTURE, all keyed
// off the quarry/prey itself (the slay/hunt target Foe, marked `threat: 'high'`):
//   • a BROOD of its spawn falls on the party (a real fight on the way in),
//   • its SOURCE OF POWER — a phylactery, a heart-fire — must be put out before it can be felled,
//   • and its true NATURE is uncovered — it was a MOTHER guarding its young (a moral choice), or a
//     HOARDER whose lair is heaped with treasure (a bonus). Mother and hoard are mutually exclusive
//     (whichever is uncovered first claims the reveal), so the beast is one thing or the other.
// Scoped to slay/hunt. Each beat fires at most once and is keyed to the actual hunted beast.
const HIGH_THREAT = { key: 'threat', op: 'eq' as const, value: 'high' }

export const modules: BeatDescriptor[] = [
  // BROOD — the quarry's spawn ambush the party. A real combat detour, and a choice of how to meet it.
  branchMatchModule({
    key: 'sy-brood',
    title: 'The quarry’s brood',
    stage: 'rising',
    requires: ['Combat'],
    weight: 5,
    description:
      'A brood of the quarry’s own spawn falls on the party before they can reach it — cut through them, drive them off with fire and noise, or draw them away from the lair. Keyed to the hunted beast; fires once.',
    prompt: 'the quarry’s spawn fall on you — how do you meet them?',
    match: {
      nodes: [
        {
          id: 'beast',
          label: 'Foe',
          where: [HIGH_THREAT, { key: 'broodFaced', op: 'absent' }],
          set: { broodFaced: lit(true) },
        },
      ],
    },
    about: { to: 'beast', label: 'involves' },
    options: [
      {
        step: {
          action: 'cut-through',
          objective: 'cut through the brood of spawn by main force and press on to the beast itself',
          completion: 'the spawn are put down and the way to the beast is open',
          interaction: 'combat',
        },
      },
      {
        step: {
          action: 'drive-off',
          objective: 'drive the brood off with fire and noise rather than fight them all',
          completion: 'the spawn scatter, and the party presses on without spending themselves',
          interaction: 'skillcheck',
        },
      },
      {
        step: {
          action: 'lure-away',
          objective: 'draw the brood away from the lair so the beast can be reached alone',
          completion: 'the spawn are led off on a false trail; the lair is quiet',
          interaction: 'stealth',
        },
      },
    ],
  }),
  // SOURCE OF POWER — find and put out the beast's phylactery / heart-fire before it can be felled.
  matchModule({
    key: 'sy-source',
    title: 'Put out the beast’s power',
    stage: 'rising',
    requires: ['SkillCheck'],
    weight: 4,
    description:
      'The beast cannot truly be killed while its source of power burns — a phylactery, a bound heart-fire, an idol it draws on. Find it and put it out, so the kill can hold. Marks the beast weakened; keyed to the hunted beast.',
    step: {
      action: 'unmake',
      objective: 'find and put out the source of the beast’s power, so it can be felled and stay felled',
      completion: 'the beast’s source of power is broken — it is mortal now, and weaker for it',
      interaction: 'skillcheck',
      check: { skill: 'lore', difficulty: 'hard' },
    },
    match: {
      nodes: [
        {
          id: 'beast',
          label: 'Foe',
          where: [HIGH_THREAT, { key: 'weakened', op: 'absent' }],
          set: { weakened: lit(true) },
        },
      ],
    },
    links: [{ to: 'beast', label: 'targets' }],
  }),
  // NATURE (a): a MOTHER — its young are in the lair. A real moral choice: spare them, take them, or end them.
  branchMatchModule({
    key: 'sy-beast-mother',
    title: 'The beast was a mother',
    stage: 'falling',
    weight: 3,
    description:
      'With the beast down, the party finds it was a mother — its young are in the lair, helpless. Spare them and leave them be, take them (to sell, to tame, to display), or finish them so none of the line remains. A genuine moral weight on what looked like a clean kill. Mutually exclusive with the treasure-hoard reveal.',
    prompt: 'the slain beast was a mother — its young are in the lair. What do you do with them?',
    match: {
      nodes: [
        {
          id: 'beast',
          label: 'Foe',
          where: [HIGH_THREAT, { key: 'natureKnown', op: 'absent' }],
          set: { natureKnown: lit(true) },
        },
      ],
    },
    about: { to: 'beast', label: 'involves' },
    options: [
      {
        step: {
          action: 'spare-young',
          objective: 'leave the beast’s young be — they did nothing, and you are no killer of helpless things',
          completion: 'the young are left to fend for themselves; the lair is quiet behind you',
          interaction: 'decision',
        },
        motivation: { drive: 'to draw a line you will not cross, even now', toward: 'beast' },
      },
      {
        step: {
          action: 'take-young',
          objective: 'take the beast’s young — to sell, to tame, or to show as proof of the deed',
          completion: 'the young are caged and carried off; what becomes of them is no longer their choice',
          interaction: 'acquisition',
        },
        aux: {
          label: 'Item',
          props: { role: lit('loot'), 'role:loot': lit(true), name: lit('the beast’s young, taken alive') },
          edge: 'rewards',
        },
        motivation: { drive: 'to turn even this to profit or advantage', toward: 'beast' },
      },
      {
        step: {
          action: 'end-line',
          objective: 'finish the young too, so nothing of the beast’s line is left to grow into the next threat',
          completion: 'the line is ended entirely; thorough, and a cold thing to have done',
          interaction: 'combat',
        },
        motivation: {
          drive: 'to leave no seed of this threat to come again, whatever it costs your conscience',
          toward: 'beast',
        },
      },
    ],
  }),
  // NATURE (b): a HOARDER — its lair is heaped with the treasure it gathered. A bonus reward.
  matchModule({
    key: 'sy-beast-hoard',
    title: 'The beast’s hoard',
    stage: 'falling',
    weight: 3,
    description:
      'With the beast down, the party finds its lair heaped with the treasure it hoarded over its long life — a bonus far beyond the bounty on its head. Mutually exclusive with the mother reveal.',
    step: {
      action: 'plunder',
      objective: 'gather up the treasure the beast hoarded in its lair over the long years',
      completion: 'the party leaves far richer than the bounty alone would ever have made them',
      interaction: 'acquisition',
    },
    match: {
      nodes: [
        {
          id: 'beast',
          label: 'Foe',
          where: [HIGH_THREAT, { key: 'natureKnown', op: 'absent' }],
          set: { natureKnown: lit(true) },
        },
      ],
    },
    links: [{ to: 'beast', label: 'involves' }],
  }),
]
