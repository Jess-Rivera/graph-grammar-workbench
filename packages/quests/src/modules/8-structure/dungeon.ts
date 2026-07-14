import { lit } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// ============================================================================
// DUNGEON TRAVERSAL — an OPTIONAL, loosely-coupled layer.
//
// Loaded for EVERY archetype (no affinity entry → universal), but it only FIRES
// when the quest's own target or home is a DUNGEON — i.e. a Location that the
// spine axiom stamped with a quest `role` AND that the world fleshed out with
// ROOMS. So explore-into-the-Sunken-Vault or escape-from-Caer-Mordath pick it up
// and delve room by room; a quest across open country has no role-bearing dungeon
// in its substrate and never touches these beats. That is the loose coupling: the
// layer keys off the world structure already present, forcing a dungeon into nothing.
//
// Each beat MATCHES a concrete room feature — a guarding foe, an environmental
// hazard, a cached reward — and grounds a step on the REAL world node (the foe you
// fight, the trap you cross, the cache you take), marking it handled so the finite
// set is traversed exactly once (`repeatable` fires the beat per feature). Because
// a dungeon has 3–5 rooms, dungeon quests run visibly longer and less uniformly
// than the bare six-stage spine — easing the three-act sameness.
//
// Safety: the foe/reward matches require `role absent`, so a delve never touches the
// quest's own target (the climax goal entity), only the dungeon's own population.
// ============================================================================

/** Match a room of the quest's dungeon: kind:room, `within` a role-bearing Location. */
const roomOfQuestDungeon = [
  { id: 'room', label: 'Location' as const, where: [{ key: 'kind', op: 'eq' as const, value: 'room' }] },
  { id: 'dungeon', label: 'Location' as const, where: [{ key: 'role', op: 'exists' as const }] },
]
const withinDungeon = { from: 'room', to: 'dungeon', label: 'within' }

export const modules: BeatDescriptor[] = [
  // Fight past a foe holding a room and press into it. Matches the foe → room → dungeon
  // chain; the foe is a real world actor (the dungeon's resident, e.g. Gravewing) or a
  // minor lurking foe minted in the room. `bested` marks it cleared.
  matchModule({
    key: 'du-clear-foe',
    title: 'Clear a guarded room',
    stage: 'rising',
    requires: ['Combat'],
    weight: 5,
    uncapped: true,
    repeatable: true,
    description: 'Fight past the foe holding a room of the dungeon, and press into it.',
    step: {
      action: 'fight-through',
      objective: 'fight past the foe holding the way and press into the room beyond',
      completion: 'the room is taken and the way deeper is open',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'foe',
          label: 'Foe',
          where: [
            { key: 'role', op: 'absent' },
            { key: 'bested', op: 'absent' },
          ],
          set: { bested: lit(true) },
        },
        ...roomOfQuestDungeon,
      ],
      edges: [{ from: 'foe', to: 'room', label: 'guards' }, withinDungeon],
    },
    links: [
      { to: 'foe', label: 'involves' },
      { to: 'room', label: 'moves_to' },
    ],
  }),

  // Get past an environmental hazard guarding a room (a trap, a flooded pit, a warded
  // threshold). The Hazard is a real world node; `passed` marks it crossed.
  matchModule({
    key: 'du-cross-hazard',
    title: 'Get past a room hazard',
    stage: 'rising',
    requires: ['SkillCheck'],
    weight: 4,
    uncapped: true,
    repeatable: true,
    description: 'Get past the environmental hazard guarding a room of the dungeon.',
    step: {
      action: 'get-past',
      objective: 'find a way past the hazard guarding the way deeper in',
      completion: 'the hazard is behind the party',
      interaction: 'skillcheck',
      check: { skill: 'athletics', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'hazard', label: 'Hazard', where: [{ key: 'passed', op: 'absent' }], set: { passed: lit(true) } },
        ...roomOfQuestDungeon,
      ],
      edges: [{ from: 'hazard', to: 'room', label: 'guards' }, withinDungeon],
    },
    links: [
      { to: 'hazard', label: 'targets' },
      { to: 'room', label: 'moves_to' },
    ],
  }),

  // Take a reward cached in a room of the dungeon — an ADDITIONAL reward beyond the
  // quest goal. `role absent` keeps it off the quest's own target relic; `taken` marks it.
  matchModule({
    key: 'du-loot-reward',
    title: 'Take the cached reward',
    stage: 'rising',
    requires: ['ItemAcquisition'],
    weight: 3,
    uncapped: true,
    repeatable: true,
    description: 'Take the reward cached in a room of the dungeon (a bonus beyond the goal).',
    step: {
      action: 'loot',
      objective: 'take the reward cached in the room',
      completion: 'the cache is the party’s',
      interaction: 'acquisition',
    },
    match: {
      nodes: [
        {
          id: 'reward',
          label: 'Item',
          where: [
            { key: 'kind', op: 'eq', value: 'relic' },
            { key: 'role', op: 'absent' },
            { key: 'taken', op: 'absent' },
          ],
          set: { taken: lit(true) },
        },
        ...roomOfQuestDungeon,
      ],
      edges: [{ from: 'reward', to: 'room', label: 'at' }, withinDungeon],
    },
    links: [
      { to: 'reward', label: 'targets' },
      { to: 'room', label: 'moves_to' },
    ],
  }),
]
