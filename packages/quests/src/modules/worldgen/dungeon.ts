import type { Grammar } from 'graph-grammar'
import { makeNode, Engine, grammar, rule, pn, pe, rn, re, counter, lit, emptyGraph } from 'graph-grammar'
import { rng, pick, int, chance, shuffle } from './rng.ts'
import type { WRoom } from './index.ts'

// ============================================================================
// DUNGEON GENERATION — a dungeon is shaped by WHAT IT IS.
//
// A natural CAVE / WARREN is grown ORGANICALLY with the graph-grammar engine (a
// spine of chambers + stochastic forks, small, with a mouth or two). A handmade
// LAIR / FORTRESS / CRYPT is BUILT to a blueprint with functional rooms in
// sensible places — an armoury beside the barracks, a service entry onto the
// stores — and more than one way in (so it is not one linear corridor). Monsters
// CONGREGATE only where they fit, and their size is keyed to the room.
//
// `growDungeonRooms(type, seed, dungeonId, mkId)` is the entry point; it returns
// `WRoom[]` with room types, entrances, depth, and the denizens of each room.
// (worldToGraph in index.ts emits these as room Locations + denizen Foe nodes.)
// ============================================================================

// dungeon ROOMS — atmospheric names for the organic chambers (and any plain chamber in a built one).
const ROOM_NAMES = [
  'the entrance hall',
  'the flooded chamber',
  'the collapsed gallery',
  'the bone vault',
  'the warded sanctum',
  'the sunken stair',
  'the gaol pits',
  'the reliquary',
  'the pillared crypt',
  'the drowned undercroft',
]

export type DungeonType = 'cave' | 'warren' | 'lair' | 'fortress' | 'crypt'
const HANDMADE_DUNGEONS = new Set<DungeonType>(['lair', 'fortress', 'crypt'])
export const BOSS_ROOMTYPES = new Set(['throne', 'sanctum', 'boss-crypt', 'brood', 'deep-chamber'])

// monster pools by dungeon type and SIZE — the bigger the size, the fewer and the deeper.
export const DUNGEON_MONSTERS: Record<DungeonType, Record<'small' | 'medium' | 'large' | 'huge', readonly string[]>> = {
  cave: {
    small: ['cave-bats', 'blind crawlers', 'swarming cave-rats'],
    medium: ['giant spiders', 'troglodytes', 'pale cave-lurkers'],
    large: ['a cave-bear', 'a chasm-worm'],
    huge: ['an elder troll that has slept here for an age'],
  },
  warren: {
    small: ['goblin scrappers', 'kobold skirmishers', 'ratkin'],
    medium: ['hobgoblin warriors', 'warg-riders'],
    large: ['a cave-troll', 'a tusked ogre'],
    huge: ['the broodmother, vast and seething'],
  },
  lair: {
    small: ['skeletal thralls', 'bound shades'],
    medium: ['wight-guards', 'bone constructs'],
    large: ['a death knight', 'a stitched flesh-golem'],
    huge: ['the lich itself, wreathed in cold fire'],
  },
  fortress: {
    small: ['levy spearmen', 'crossbow sentries'],
    medium: ['veteran men-at-arms', 'sworn knights'],
    large: ['an ogre brute in chains', 'a siege-troll'],
    huge: ['the warlord upon the high seat'],
  },
  crypt: {
    small: ['shambling ghouls', 'grave-rats'],
    medium: ['barrow-wights', 'cere-cloth revenants'],
    large: ['a grave-titan'],
    huge: ['the crypt-lord on its bier'],
  },
}
// flavourful names for the FUNCTIONAL rooms of a handmade dungeon (one drawn per room type).
const ROOM_TYPE_NAMES: Record<string, readonly string[]> = {
  gatehouse: ['the gatehouse', 'the iron gate', 'the outer ward'],
  'service-entrance': ['the sally-port', 'the service stair', 'the postern gate', 'the drain-mouth'],
  hall: ['the great hall', 'the pillared hall', 'the muster court'],
  armory: ['the armoury', 'the weapon-vault', 'the arsenal'],
  barracks: ['the barracks', 'the guardroom', 'the sleeping-warren'],
  storeroom: ['the stores', 'the granary-vault', 'the supply hall'],
  infirmary: ['the infirmary', 'the surgeon’s room', 'the lazaret'],
  assembly: ['the muster-hall', 'the assembly floor', 'the war-room'],
  treasury: ['the treasury', 'the hoard-vault', 'the reliquary'],
  throne: ['the throne room', 'the high seat'],
  sanctum: ['the inner sanctum', 'the phylactery vault', 'the dark chancel'],
  'boss-crypt': ['the central crypt', 'the lord’s tomb', 'the bier-chamber'],
  oratory: ['the oratory', 'the shrine of bone', 'the chant-hall'],
  cells: ['the holding cells', 'the oubliette', 'the slave-pens'],
  kitchens: ['the kitchens', 'the rendering-room'],
}
// extra, non-essential rooms a handmade dungeon may also have (the "treasuries, medic tents, assembling
// halls" and the like) — drawn to flesh it out beyond the necessary core.
const HANDMADE_EXTRAS = ['oratory', 'cells', 'kitchens', 'assembly', 'infirmary']

function pickDenizens(dt: DungeonType, roomType: string, r: () => number): WRoom['denizens'] | undefined {
  const M = DUNGEON_MONSTERS[dt]
  switch (roomType) {
    case 'barracks':
      return { kind: pick(r, M.small), size: 'small', count: int(r, 4, 8) } // a whole garrison sleeps here
    case 'nest':
      return { kind: pick(r, M.small), size: 'small', count: int(r, 3, 6) }
    case 'armory':
      return chance(r, 0.7) ? { kind: pick(r, M.medium), size: 'medium', count: int(r, 1, 2) } : undefined
    case 'gatehouse':
    case 'service-entrance':
      return chance(r, 0.6) ? { kind: pick(r, M.small), size: 'small', count: int(r, 1, 2) } : undefined // sentries
    case 'hall':
      return chance(r, 0.5) ? { kind: pick(r, M.medium), size: 'medium', count: int(r, 1, 3) } : undefined // a patrol
    case 'treasury':
      return { kind: pick(r, M.large), size: 'large', count: 1 } // a single fearsome guardian
    case 'chamber':
      return chance(r, 0.4) ? { kind: pick(r, M.small), size: 'small', count: int(r, 1, 3) } : undefined
    // boss rooms get the resident named foe (or a huge denizen, set by the caller); infirmary /
    // assembly / storeroom / cells / kitchens / oratory are non-combat and stay empty by default.
    default:
      return undefined
  }
}

const roomTypeName = (roomType: string, r: () => number): string => {
  const pool = ROOM_TYPE_NAMES[roomType]
  return pool ? pick(r, pool) : pick(r, ROOM_NAMES)
}
/** BFS depth (rooms reachable in N hops from any entrance) — the dungeon-traversal layer reads it, and
 *  worldToGraph lays rooms out by it. */
function assignDungeonDepth(rooms: WRoom[], entranceIds: string[]) {
  const byId = new Map(rooms.map((rm) => [rm.id, rm]))
  const dist = new Map<string, number>(entranceIds.map((id) => [id, 0]))
  const queue = [...entranceIds]
  while (queue.length) {
    const id = queue.shift()!
    const d = dist.get(id)!
    for (const n of byId.get(id)?.leadsTo ?? [])
      if (!dist.has(n)) {
        dist.set(n, d + 1)
        queue.push(n)
      }
  }
  for (const rm of rooms) rm.depth = dist.get(rm.id) ?? 0
}

/** The GRAPH GRAMMAR that BUILDS a handmade lair / fortress / crypt by PATTERN MATCHING. Distinct room
 *  LABELS (Hall, Barracks, Armoury, Storeroom, Kitchen, Treasury, Prison, Guardpost, …) let each rule
 *  MATCH an existing room and attach a related one in a sensible place — so adjacency is emergent, not
 *  baked into one mega-rule:
 *   • the grand `Hall` is a HUB that grows several different ENTRANCES (a gatehouse + stochastic
 *     service/sally entries, each flagged `entrance`) and wings → branching, never one linear corridor;
 *   • a `Kitchen` is matched onto a `Storeroom`; `Ablutions` onto a `Barracks`; the `Treasury` and the
 *     `Prison` are each reached THROUGH a `Guardpost` checkpoint (Hall → Guardpost → vault), so the
 *     guards sit between the hall and the vault, not behind its door;
 *   • the LORD'S SEAT (boss) is the DEEPEST room and GUARANTEED — reached down an `Approach` off the
 *     hall (Hall → Approach → [TrapRoom →] boss), never immediately off the hall; a `TrapRoom` gauntlet
 *     may be rolled before the boss (and before the treasury);
 *   • the INFIRMARY sits next to the stores OR a node off them (storeroom / kitchen); a CORPSE ROOM is
 *     placed deep down the approach, far from the barracks and living quarters; plus stochastic
 *     training halls, arenas, drinking pits, monster kennels, oratories, chambers;
 *   • optional rooms are a GENUINE roll — a build/skip PEER pair at one priority, weight ∝ probability
 *     (the engine's equal-priority peer-weighting), since a bare `probability` is a no-op under the
 *     priority strategy (it would just retry until it built). So the extra-room set really varies by
 *     seed: two dungeons of a type are rarely alike;
 *   • corridors (and gated doors, and `hidden_passage` tunnels) are UNDIRECTED — a passage is walked
 *     both ways; `hidden_passage` secretly links the treasury / prison to a far chamber;
 *   • KEYS are tracked and never locked behind their own door: the INNER door (guardpost → vault)
 *     becomes a `gated` way, and the `Key` is held in the guardpost on the OUTER side (`holds`), with
 *     an `opens` edge to the vault it unlocks.
 *  Run it (per `dseed`) to generate a typed, branching, gated, varied dungeon. */
function handmadeDungeonGrammar(dungeonType: DungeonType, dseed = 1): Grammar {
  const bossLabel = dungeonType === 'crypt' ? 'Crypt' : dungeonType === 'fortress' ? 'Throne' : 'Sanctum'
  const start = emptyGraph()
  start.nodes.push(makeNode('Plan', {}, 0, 0))
  // a corridor is a passage you walk BOTH ways — an UNDIRECTED edge (doors and halls are two-way). Only
  // a genuine one-way (a secret drop) would be directed; this blueprint has none.
  const corr = (id: string, a: string, b: string) => re(id, a, b, { label: 'corridor', directed: false })
  const corrPe = (id: string, a: string, b: string) => pe(id, a, b, { label: 'corridor', anyDirection: true })
  // "match an ANCHOR room, attach a NEW room beside it by a corridor" — the workhorse adjacency rule.
  const attach = (
    name: string,
    anchor: string,
    child: string,
    o: {
      p: number
      prob?: number
      max?: number
      desc: string
      childProps?: Record<string, ReturnType<typeof lit>>
      nac?: Parameters<typeof rule>[0]['nac']
    },
  ) =>
    rule({
      name,
      description: o.desc,
      priority: o.p,
      ...(o.prob !== undefined ? { probability: o.prob } : {}),
      ...(o.max !== undefined ? { maxApplications: o.max } : {}),
      ...(o.nac ? { nac: o.nac } : {}),
      lhs: { nodes: [pn('a', anchor)], edges: [] },
      rhs: {
        nodes: [rn('a', anchor, { mapFrom: 'a' }), rn('b', child, o.childProps ? { setProps: o.childProps } : {})],
        edges: [corr('c', 'a', 'b')],
      },
    })
  const noRoom = (label: string): Parameters<typeof rule>[0]['nac'] => [{ nodes: [pn('x', label)], edges: [] }]
  // GENUINELY-STOCHASTIC optional room. Under the `priority` strategy a bare `probability` is a no-op (a
  // prob-skip just retries the same top rule until it passes, so the room ALWAYS ends up built). To make
  // the roll real, emit a BUILD/SKIP pair at ONE shared priority and let the engine's equal-priority
  // PEER-WEIGHTING decide between them (weight ∝ prob): exactly one fires, marking the anchor `decided`
  // so the choice is made ONCE. Result: the room appears with ~`prob` chance, varying with the seed — so
  // two dungeons of a type really do differ in which extra rooms they hold.
  const maybe = (
    name: string,
    anchor: string,
    child: string,
    o: {
      p: number
      prob: number
      desc: string
      childProps?: Record<string, ReturnType<typeof lit>>
      nac?: Parameters<typeof rule>[0]['nac']
    },
  ) => {
    const flag = `decided_${name.replace(/[^a-z0-9]/gi, '_')}`
    const dec = { predicates: [{ key: flag, op: 'absent' as const }] }
    const build = rule({
      name,
      description: o.desc,
      priority: o.p,
      weight: Math.max(1, Math.round(o.prob * 100)),
      maxApplications: 1,
      ...(o.nac ? { nac: o.nac } : {}),
      lhs: { nodes: [pn('a', anchor, dec)], edges: [] },
      rhs: {
        nodes: [
          rn('a', anchor, { mapFrom: 'a', setProps: { [flag]: lit(true) } }),
          rn('b', child, o.childProps ? { setProps: o.childProps } : {}),
        ],
        edges: [corr('c', 'a', 'b')],
      },
    })
    const skip = rule({
      name: `${name}-skip`,
      description: `(the roll comes up against it: no ${child.toLowerCase()} this time)`,
      priority: o.p,
      weight: Math.max(1, Math.round((1 - o.prob) * 100)),
      maxApplications: 1,
      lhs: { nodes: [pn('a', anchor, dec)], edges: [] },
      rhs: { nodes: [rn('a', anchor, { mapFrom: 'a', setProps: { [flag]: lit(true) } })], edges: [] },
    })
    return [build, skip]
  }
  // Like `maybe`, but the room may hang off ANY of several HOSTS (weight-biased toward the first), so a
  // free-floating room (an oratory, a kennel) isn't always a Hall-spoke — it connects through varied
  // interior rooms (chambers, the deep approach, the barracks), giving a networked layout, not a star.
  // The build/skip decision is recorded on the persistent HALL (so it's made once regardless of which
  // host wins); a host whose room doesn't exist this run is simply skipped in the peer draw.
  const maybeOn = (
    name: string,
    child: string,
    hosts: { label: string; w: number }[],
    o: { p: number; prob: number; desc: string; childProps?: Record<string, ReturnType<typeof lit>> },
  ) => {
    const flag = `decided_${name.replace(/[^a-z0-9]/gi, '_')}`
    const dec = { predicates: [{ key: flag, op: 'absent' as const }] }
    const childRn = () => rn('b', child, o.childProps ? { setProps: o.childProps } : {})
    const builds = hosts.map((h) =>
      rule({
        name: `${name}-on-${h.label.toLowerCase()}`,
        description: `${o.desc} (off the ${h.label.toLowerCase()})`,
        priority: o.p,
        weight: Math.max(1, Math.round(o.prob * h.w)),
        maxApplications: 1,
        lhs:
          h.label === 'Hall'
            ? { nodes: [pn('hall', 'Hall', dec)], edges: [] }
            : { nodes: [pn('hall', 'Hall', dec), pn('a', h.label)], edges: [] },
        rhs:
          h.label === 'Hall'
            ? {
                nodes: [rn('hall', 'Hall', { mapFrom: 'hall', setProps: { [flag]: lit(true) } }), childRn()],
                edges: [corr('c', 'hall', 'b')],
              }
            : {
                nodes: [
                  rn('hall', 'Hall', { mapFrom: 'hall', setProps: { [flag]: lit(true) } }),
                  rn('a', h.label, { mapFrom: 'a' }),
                  childRn(),
                ],
                edges: [corr('c', 'a', 'b')],
              },
      }),
    )
    const totalW = hosts.reduce((s, h) => s + h.w, 0)
    const skip = rule({
      name: `${name}-skip`,
      description: `(the roll comes up against it: no ${child.toLowerCase()} this time)`,
      priority: o.p,
      weight: Math.max(1, Math.round((1 - o.prob) * totalW)),
      maxApplications: 1,
      lhs: { nodes: [pn('hall', 'Hall', dec)], edges: [] },
      rhs: { nodes: [rn('hall', 'Hall', { mapFrom: 'hall', setProps: { [flag]: lit(true) } })], edges: [] },
    })
    return [...builds, skip]
  }

  const foundHall = rule({
    name: 'found-the-hall',
    description: 'The complex begins as a grand HALL — the hub everything else hangs off.',
    priority: 100,
    maxApplications: 1,
    lhs: { nodes: [pn('plan', 'Plan')], edges: [] },
    rhs: { nodes: [rn('hall', 'Hall', { setProps: { grand: lit(true) } })], edges: [] },
  })
  // ENTRANCES — the hall takes more than one way in (a main gate + stochastic extra entries → branching).
  const mainGate = attach('main-gate', 'Hall', 'Gatehouse', {
    p: 95,
    max: 1,
    desc: 'The hall opens by a main gatehouse — the front way in.',
    childProps: { entrance: lit(true) }, // a way IN — flagged so the entrance(s) are recorded
  })
  const serviceEntry = attach('service-entrance', 'Hall', 'ServiceEntrance', {
    p: 90,
    prob: 0.85,
    max: 1,
    desc: 'A service entrance opens onto the hall — a second, humbler way in.',
    childProps: { entrance: lit(true) },
  })
  const sallyPort = attach('sally-port', 'Hall', 'SallyPort', {
    p: 88,
    prob: 0.5,
    max: 2,
    desc: 'A sally port (or two) gives the hall yet more ways in — stochastic, so the entrance count varies.',
    childProps: { entrance: lit(true) },
  })
  // GARRISON WING — barracks off the hall, with the armoury + ablutions matched ONTO the barracks.
  const garrison = attach('garrison-wing', 'Hall', 'Barracks', {
    p: 82,
    max: 1,
    desc: 'A barracks wing opens off the hall.',
  })
  const armoury = attach('armoury-by-barracks', 'Barracks', 'Armoury', {
    p: 80,
    prob: 0.85,
    max: 1,
    desc: 'The armoury is matched RIGHT ONTO the barracks — arms kept where the soldiers sleep.',
  })
  const ablutions = attach('ablutions-by-barracks', 'Barracks', 'Ablutions', {
    p: 78,
    prob: 0.7,
    max: 1,
    desc: 'Ablutions (baths/latrines) sit next to the barracks.',
  })
  // SUPPLY WING — storeroom off the hall, kitchen matched onto the storeroom.
  const supply = attach('supply-wing', 'Hall', 'Storeroom', { p: 74, max: 1, desc: 'A storeroom opens off the hall.' })
  const kitchen = attach('kitchen-by-storeroom', 'Storeroom', 'Kitchen', {
    p: 72,
    prob: 0.85,
    max: 1,
    desc: 'A kitchen is matched onto the storeroom — kept close to the stores it draws on.',
  })
  // VALUABLES — treasury + prison, each reached THROUGH a guardpost: the guardpost is the checkpoint
  // BETWEEN the hall and the vault (Hall → Guardpost → Vault), so the guards (and the key they hold)
  // sit on the OUTER side of the gate, not locked behind it.
  const guardedVault = (name: string, vault: string, p: number, prob?: number) =>
    rule({
      name,
      description: `A ${vault.toLowerCase()} opens off the hall, reached through a guardpost set as its checkpoint — guards posted between the hall and the vault.`,
      priority: p,
      ...(prob !== undefined ? { probability: prob } : {}),
      maxApplications: 1,
      lhs: { nodes: [pn('hall', 'Hall')], edges: [] },
      rhs: {
        nodes: [rn('hall', 'Hall', { mapFrom: 'hall' }), rn('guard', 'Guardpost', {}), rn('v', vault, {})],
        edges: [corr('cg', 'hall', 'guard'), corr('cv', 'guard', 'v')],
      },
    })
  const treasury = guardedVault('treasury', 'Treasury', 68)
  const prison = guardedVault('prison', 'Prison', 62, 0.7)
  // THE SANCTUM WING — the lord's seat is the DEEPEST room, reached down an approach (never immediately
  // off the hall), and GUARANTEED. A trap room may be rolled on the approach as a gauntlet before it.
  //   Hall → Approach → [TrapRoom →] «boss»   (boss 2–3 nodes deep, always present)
  const sanctumApproach = rule({
    name: 'sanctum-approach',
    description: "A deep approach opens off the hall and descends toward the lord's seat — the way to the depths.",
    priority: 58,
    maxApplications: 1,
    lhs: { nodes: [pn('hall', 'Hall')], edges: [] },
    rhs: {
      nodes: [rn('hall', 'Hall', { mapFrom: 'hall' }), rn('ap', 'Approach', {})],
      edges: [corr('c', 'hall', 'ap')],
    },
  })
  const sanctumTrapRules = maybe('trap-before-sanctum', 'Approach', 'TrapRoom', {
    p: 55,
    prob: 0.55,
    desc: "A trap room is set on the approach — a gauntlet to brave before the lord's seat (stochastic).",
    childProps: { trap: lit(true) },
  })
  // boss BEHIND the trap, when one was rolled (matches the approach→trap chain so it never grabs a
  // treasury trap). Highest of the two boss rules, so it wins when a trap exists.
  const bossBehindTrap = rule({
    name: 'lords-seat-beyond-the-trap',
    description: `The ${bossLabel.toLowerCase()} lies BEYOND the trap room — the deepest room, won only past the gauntlet.`,
    priority: 53,
    maxApplications: 1,
    lhs: { nodes: [pn('ap', 'Approach'), pn('t', 'TrapRoom')], edges: [corrPe('c', 'ap', 't')] },
    rhs: {
      nodes: [
        rn('ap', 'Approach', { mapFrom: 'ap' }),
        rn('t', 'TrapRoom', { mapFrom: 't' }),
        rn('b', bossLabel, { setProps: { boss: lit(true) } }),
      ],
      edges: [corr('c', 'ap', 't'), corr('cb', 't', 'b')],
    },
  })
  // boss at the end of the approach when NO trap was rolled (NAC: a boss does not already exist).
  const bossDeep = rule({
    name: 'lords-seat-deep',
    description: `The ${bossLabel.toLowerCase()} lies at the end of the approach — the deepest room of the complex.`,
    priority: 51,
    maxApplications: 1,
    nac: [{ nodes: [pn('existing', bossLabel)], edges: [] }],
    lhs: { nodes: [pn('ap', 'Approach')], edges: [] },
    rhs: {
      nodes: [rn('ap', 'Approach', { mapFrom: 'ap' }), rn('b', bossLabel, { setProps: { boss: lit(true) } })],
      edges: [corr('cb', 'ap', 'b')],
    },
  })
  // KEYS + GATES — the INNER door (guardpost → vault) becomes the GATED way, and the KEY is held in the
  // guardpost, which sits OUTSIDE that gate (reachable from the hall). So the key is never locked behind
  // the very door it opens: the guards on the near side hold the key to the vault behind them. Tracked
  // by `holds` (where the key is) + `opens` (what it unlocks). The chain's vault label disambiguates
  // which guardpost is the treasury's vs the prison's.
  const keyRule = (name: string, vault: string, p: number, prob: number) =>
    rule({
      name,
      description: `Lock the ${vault.toLowerCase()}: the door from its guardpost becomes a GATED way, and the KEY is held in the guardpost OUTSIDE the gate (\`holds\` = where it is, \`opens\` = what it unlocks).`,
      priority: p,
      probability: prob,
      maxApplications: 1,
      lhs: {
        nodes: [pn('hall', 'Hall'), pn('guard', 'Guardpost'), pn('vault', vault)],
        edges: [corrPe('cg', 'hall', 'guard'), corrPe('cv', 'guard', 'vault')],
      },
      rhs: {
        nodes: [
          rn('hall', 'Hall', { mapFrom: 'hall' }),
          rn('guard', 'Guardpost', { mapFrom: 'guard' }),
          rn('vault', vault, { mapFrom: 'vault' }),
          rn('key', 'Key', { setProps: { opensType: lit(vault.toLowerCase()) } }),
        ],
        edges: [
          corr('cg', 'hall', 'guard'), // preserve the OUTER corridor (hall ↔ guardpost), still open
          re('cv', 'guard', 'vault', { label: 'gated', directed: false }), // relabel INNER door → gated
          re('h', 'guard', 'key', { label: 'holds', directed: true }), // the key is HELD in the guardpost
          re('o', 'key', 'vault', { label: 'opens', directed: true }), // and OPENS the vault behind the gate
        ],
      },
    })
  const gateTreasury = keyRule('gate-and-key-the-treasury', 'Treasury', 50, 0.9)
  const gatePrison = keyRule('gate-and-key-the-prison', 'Prison', 48, 0.8)
  // OPTIONAL / EXTRA rooms — each a GENUINE stochastic roll (build/skip peer pair), so the extra-room set
  // varies seed to seed (two dungeons of a type are rarely alike) + deeper BRANCHING.
  const antechamberRules = maybe('gatehouse-antechamber', 'Gatehouse', 'Chamber', {
    p: 44,
    prob: 0.5,
    desc: 'The gatehouse sometimes opens a slot of its own — an antechamber.',
  })
  // an oratory has no fixed place — it may open off a deeper chamber as readily as off the hall.
  const oratoryRules = maybeOn(
    'oratory',
    'Oratory',
    [
      { label: 'Chamber', w: 2 },
      { label: 'Hall', w: 1 },
    ],
    {
      p: 42,
      prob: 0.45,
      desc: 'Sometimes a shrine/oratory opens off a chamber or the hall.',
    },
  )
  // INFIRMARY — kept near the stores, but not strictly adjacent: it sits ON the storeroom, OR one room
  // away (onto the kitchen, which is itself on the storeroom) — so it is within a node or two of the
  // supplies, with placement variety. The `noRoom('Infirmary')` NAC keeps it to ONE per complex.
  // PEERS at one priority (weight-biased) — so the infirmary lands ADJACENT to the stores (onto the
  // storeroom) ~60% or a node away (onto the kitchen, itself on the storeroom) ~40%, with variety. The
  // `noRoom('Infirmary')` NAC keeps it to one; if the kitchen is missing, the peer draw falls to the store.
  const infirmaryByStores = rule({
    name: 'infirmary-by-stores',
    description: 'An infirmary is set ONTO the storeroom — the medical stores kept right beside the supplies.',
    priority: 40,
    weight: 6,
    maxApplications: 1,
    nac: noRoom('Infirmary'),
    lhs: { nodes: [pn('a', 'Storeroom')], edges: [] },
    rhs: { nodes: [rn('a', 'Storeroom', { mapFrom: 'a' }), rn('b', 'Infirmary', {})], edges: [corr('c', 'a', 'b')] },
  })
  const infirmaryNearStores = rule({
    name: 'infirmary-near-stores',
    description:
      'Or the infirmary sits a room off the stores (onto the kitchen) — still within a node of the supplies.',
    priority: 40,
    weight: 4,
    maxApplications: 1,
    nac: noRoom('Infirmary'),
    lhs: { nodes: [pn('a', 'Kitchen')], edges: [] },
    rhs: { nodes: [rn('a', 'Kitchen', { mapFrom: 'a' }), rn('b', 'Infirmary', {})], edges: [corr('c', 'a', 'b')] },
  })
  // TRAP BEFORE THE TREASURY — a trap room on the treasury approach (off its guardpost, before the gated
  // door), the analogue of the sanctum's gauntlet. Matches the guardpost gated to a Treasury (so it is
  // the treasury's, not the prison's), after the gate has been laid (priority < gate's 50).
  // build/skip PEERS (weight-biased) on the treasury's guardpost (gated to a Treasury, so it is the
  // treasury's, not the prison's), marked `trtrap` so the roll is made once.
  const trGuard = () => ({
    nodes: [pn('guard', 'Guardpost', { predicates: [{ key: 'trtrap', op: 'absent' as const }] }), pn('v', 'Treasury')],
    edges: [pe('g', 'guard', 'v', { label: 'gated', anyDirection: true })],
  })
  const trapTreasuryBuild = rule({
    name: 'trap-before-treasury',
    description: 'A trap room is set on the treasury approach, at its guardpost before the gated door.',
    priority: 49,
    weight: 45,
    maxApplications: 1,
    lhs: { nodes: trGuard().nodes, edges: trGuard().edges },
    rhs: {
      nodes: [
        rn('guard', 'Guardpost', { mapFrom: 'guard', setProps: { trtrap: lit(true) } }),
        rn('v', 'Treasury', { mapFrom: 'v' }),
        rn('t', 'TrapRoom', { setProps: { trap: lit(true) } }),
      ],
      edges: [re('g', 'guard', 'v', { label: 'gated', directed: false }), corr('ct', 'guard', 't')],
    },
  })
  const trapTreasurySkip = rule({
    name: 'trap-before-treasury-skip',
    description: '(no trap set on the treasury approach this time)',
    priority: 49,
    weight: 55,
    maxApplications: 1,
    lhs: { nodes: trGuard().nodes, edges: trGuard().edges },
    rhs: {
      nodes: [
        rn('guard', 'Guardpost', { mapFrom: 'guard', setProps: { trtrap: lit(true) } }),
        rn('v', 'Treasury', { mapFrom: 'v' }),
      ],
      edges: [re('g', 'guard', 'v', { label: 'gated', directed: false })],
    },
  })
  // EXTRA PROBABILISTIC ROOMS — colour a complex beyond its functional core; each rolls in only sometimes,
  // so two dungeons of a type are rarely alike. Placed by sense: a training hall + drinking pit off the
  // barracks (where the warband lives), an arena + monster kennel off the hall (the lord's blood-sports
  // and beasts), and a CORPSE ROOM down the deep approach — far from the barracks and living quarters.
  // a training hall sits by the barracks (the garrison drills there) but may also be a chamber of its own.
  const trainingRules = maybeOn(
    'training-hall',
    'TrainingHall',
    [
      { label: 'Barracks', w: 2 },
      { label: 'Chamber', w: 1 },
    ],
    {
      p: 46,
      prob: 0.4,
      desc: 'A training hall opens off the barracks or a chamber — where the garrison drills.',
    },
  )
  // an arena/pit is the lord's blood-sport — off the hall, or a chamber given over to it.
  const arenaRules = maybeOn(
    'arena',
    'Arena',
    [
      { label: 'Chamber', w: 2 },
      { label: 'Hall', w: 1 },
    ],
    {
      p: 45,
      prob: 0.3,
      desc: 'A fighting arena/pit opens off a chamber or the hall — the lord’s blood-sport.',
    },
  )
  // a drinking pit is where the warband carouses — by the barracks, or a den of its own.
  const drinkingRules = maybeOn(
    'drinking-pit',
    'DrinkingPit',
    [
      { label: 'Barracks', w: 2 },
      { label: 'Chamber', w: 1 },
    ],
    {
      p: 43,
      prob: 0.4,
      desc: 'A drinking pit opens off the barracks or a chamber — where the warband carouses.',
    },
  )
  // a monster kennel — beasts caged away from the hall as often as off it (a deep chamber suits them).
  const kennelRules = maybeOn(
    'monster-kennel',
    'Kennel',
    [
      { label: 'Chamber', w: 2 },
      { label: 'Hall', w: 1 },
    ],
    {
      p: 41,
      prob: 0.35,
      desc: 'A monster kennel opens off a chamber or the hall — beasts kept caged for the hunt or the pit.',
    },
  )
  // CORPSE ROOM — a charnel/ossuary placed DEEP: off the sanctum approach or a chamber, never the hall and
  // never adjacent to the barracks/living quarters (both hosts sit ≥2 nodes from the garrison wing).
  const corpseRules = maybeOn(
    'corpse-room',
    'CorpseRoom',
    [
      { label: 'Approach', w: 2 },
      { label: 'Chamber', w: 1 },
    ],
    {
      p: 39,
      prob: 0.4,
      desc: 'A corpse room/charnel lies down the deep approach or a far chamber — kept away from the living.',
    },
  )
  // chambers are laid BEFORE the free-floating decorative rooms (priority above them), so those rooms
  // have interior chambers to hang off — they connect through the dungeon, not all back to the hall.
  const extraChamber = attach('extra-chamber', 'Hall', 'Chamber', {
    p: 47,
    prob: 0.6,
    max: 3,
    desc: 'Extra chambers off the hall — interior rooms other rooms can branch from.',
  })
  const branchDeeper = attach('branch-deeper', 'Chamber', 'Chamber', {
    p: 32,
    prob: 0.5,
    max: 4,
    desc: 'A chamber branches into a further chamber — depth + branching, not one linear run.',
  })
  // CROSS-LINK — join two chambers into a loop, so the layout is a network, not a tree.
  const crossLink = rule({
    name: 'cross-link-chambers',
    description: 'Two chambers are joined by a corridor — a loop, so the dungeon is not a pure tree.',
    priority: 26,
    probability: 0.4,
    maxApplications: 2,
    lhs: { nodes: [pn('x', 'Chamber'), pn('y', 'Chamber')], edges: [] },
    rhs: {
      nodes: [rn('x', 'Chamber', { mapFrom: 'x' }), rn('y', 'Chamber', { mapFrom: 'y' })],
      edges: [corr('l', 'x', 'y')],
    },
  })
  // HIDDEN TUNNELS — a secret passage from the treasury (and the prison) to a far chamber.
  const hiddenTunnel = (name: string, from: string, p: number, prob: number) =>
    rule({
      name,
      description: `A HIDDEN passage secretly links the ${from.toLowerCase()} to a chamber — a covert way the corridors don't show.`,
      priority: p,
      probability: prob,
      maxApplications: 1,
      lhs: { nodes: [pn('v', from), pn('c', 'Chamber')], edges: [] },
      rhs: {
        nodes: [rn('v', from, { mapFrom: 'v' }), rn('c', 'Chamber', { mapFrom: 'c' })],
        // a secret passage is crept BOTH ways — undirected, like the corridors.
        edges: [re('hp', 'v', 'c', { label: 'hidden_passage', directed: false })],
      },
    })
  const hiddenTreasury = hiddenTunnel('hidden-tunnel-from-treasury', 'Treasury', 22, 0.6)
  const hiddenPrison = hiddenTunnel('hidden-tunnel-from-prison', 'Prison', 20, 0.5)

  return grammar(
    'dungeon:' + dungeonType,
    [
      foundHall,
      mainGate,
      serviceEntry,
      sallyPort,
      garrison,
      armoury,
      ablutions,
      supply,
      kitchen,
      treasury,
      prison,
      sanctumApproach,
      ...sanctumTrapRules,
      bossBehindTrap,
      bossDeep,
      gateTreasury,
      gatePrison,
      trapTreasuryBuild,
      trapTreasurySkip,
      ...antechamberRules,
      ...oratoryRules,
      infirmaryByStores,
      infirmaryNearStores,
      ...trainingRules,
      ...arenaRules,
      ...drinkingRules,
      ...kennelRules,
      ...corpseRules,
      extraChamber,
      branchDeeper,
      crossLink,
      hiddenTreasury,
      hiddenPrison,
    ],
    start,
    { strategy: 'priority', maxSteps: -1, maxNodes: 56, seed: dseed >>> 0 },
  )
}

/** The GRAPH GRAMMAR for a dungeon of the given TYPE — one loadable, runnable grammar per type.
 *  Natural caves/warrens grow ORGANICALLY (`open` the mouth, `hollow-out` a spine of chambers, `fork`
 *  side-passages — a warren forks far more — then `pinch-out` a deep chamber); handmade
 *  lairs/fortresses/crypts are BUILT to a blueprint (see handmadeDungeonGrammar). Exported so all five
 *  types can be serialized + loaded alongside the quest module grammars. */
export function dungeonGrammar(dungeonType: DungeonType, dseed = 1): Grammar {
  if (HANDMADE_DUNGEONS.has(dungeonType)) return handmadeDungeonGrammar(dungeonType, dseed)
  const start = emptyGraph()
  // the Mouth IS the way in — flagged so the organic dungeon's entrance is recorded, like the handmade ones.
  start.nodes.push(makeNode('Mouth', { tier: 0, entrance: true }, 0, 0))
  const open = rule({
    name: 'open',
    priority: 20,
    maxApplications: 1,
    lhs: { nodes: [pn('s', 'Mouth')], edges: [] },
    rhs: {
      nodes: [rn('s', 'Mouth', { mapFrom: 's' }), rn('p', 'Frontier', {})],
      edges: [re('c', 's', 'p', { label: 'corridor', directed: false })],
    },
  })
  const grow = rule({
    name: 'hollow-out',
    priority: 5,
    weight: 2,
    maxApplications: 24,
    lhs: { nodes: [pn('p', 'Frontier')], edges: [] },
    rhs: {
      nodes: [rn('r', 'Cave', { mapFrom: 'p', setProps: { tier: counter() } }), rn('p2', 'Frontier', {})],
      edges: [re('c', 'r', 'p2', { label: 'corridor', directed: false })],
    },
  })
  // `fork` and `hollow-out` are PEERS at priority 5, so the engine draws between them WEIGHT-biased
  // each step (see the priority strategy): a warren leans branchy (fork outweighs the spine), a cave
  // leans linear (the spine outweighs forks). `pinch-out` is the lowest priority, so it only seals the
  // frontier once the budget is full and neither peer can grow — never a premature dead end.
  const fork = rule({
    name: 'fork',
    priority: 5,
    probability: dungeonType === 'warren' ? 0.7 : 0.45,
    weight: dungeonType === 'warren' ? 3 : 1,
    maxApplications: dungeonType === 'warren' ? 12 : 5,
    lhs: { nodes: [pn('c', 'Cave')], edges: [] },
    rhs: {
      nodes: [rn('c', 'Cave', { mapFrom: 'c' }), rn('s', 'Cave', { setProps: { tier: counter() } })],
      edges: [re('e', 'c', 's', { label: 'corridor', directed: false })],
    },
  })
  const seal = rule({
    name: 'pinch-out',
    priority: 1,
    maxApplications: 1,
    lhs: { nodes: [pn('p', 'Frontier')], edges: [] },
    rhs: { nodes: [rn('d', 'Cave', { mapFrom: 'p', setProps: { tier: counter(), deep: lit(true) } })], edges: [] },
  })
  const maxNodes = dungeonType === 'warren' ? 9 + (Math.abs(dseed >>> 0) % 7) : 3 + (Math.abs(dseed >>> 0) % 5)
  return grammar('dungeon:' + dungeonType, [open, grow, fork, seal], start, {
    strategy: 'priority',
    maxSteps: -1,
    maxNodes,
    seed: dseed >>> 0,
  })
}

/** Grow a dungeon's rooms, SHAPED BY ITS TYPE. Natural caves/warrens grow organically with the graph
 *  grammar engine (chambers + forks, a mouth or two); handmade lairs/fortresses/crypts are laid out to
 *  a blueprint — functional rooms in sensible places, an armoury beside the barracks, a service entry
 *  onto the stores, and more than one way in. Returns `WRoom[]` with room types, entrances, depth, and
 *  the monsters that congregate in each. */
export function growDungeonRooms(
  dungeonType: DungeonType,
  dseed: number,
  dungeonId: string,
  mkId: () => string,
): WRoom[] {
  const r = rng(dseed >>> 0)
  const rooms: WRoom[] = []
  const mk = (roomType: string, name: string, entrance = false): WRoom => {
    const rm: WRoom = { id: mkId(), name, dungeon: dungeonId, leadsTo: [], depth: 0, roomType }
    if (entrance) rm.entrance = true
    rooms.push(rm)
    return rm
  }
  const join = (a: WRoom, b: WRoom) => {
    if (a === b) return
    if (!a.leadsTo.includes(b.id)) a.leadsTo.push(b.id)
    if (!b.leadsTo.includes(a.id)) b.leadsTo.push(a.id)
  }
  const entranceIds: string[] = []

  if (HANDMADE_DUNGEONS.has(dungeonType)) {
    // ── BLUEPRINT: a built complex with two ways in and a functional core ──
    const gate = mk('gatehouse', roomTypeName('gatehouse', r), true)
    const hall = mk('hall', roomTypeName('hall', r))
    join(gate, hall)
    // garrison wing — the armoury is RIGHT BESIDE the barracks, both reachable from the hall.
    const armory = mk('armory', roomTypeName('armory', r))
    const barracks = mk('barracks', roomTypeName('barracks', r))
    join(armory, barracks)
    join(hall, barracks)
    // supply wing + the SERVICE ENTRANCE that opens onto the stores (next to the armoury), so there is
    // a second, grounded way in — and a LOOP back to the hall, not one linear corridor.
    const store = mk('storeroom', roomTypeName('storeroom', r))
    join(armory, store)
    const service = mk('service-entrance', roomTypeName('service-entrance', r), true)
    join(service, store)
    // the deep, important rooms hang off the hall: the treasury (guarded) and the lord's seat (boss).
    const treasury = mk('treasury', roomTypeName('treasury', r))
    join(hall, treasury)
    const bossType = dungeonType === 'crypt' ? 'boss-crypt' : dungeonType === 'fortress' ? 'throne' : 'sanctum'
    const boss = mk(bossType, roomTypeName(bossType, r))
    join(hall, boss)
    // EXTRA rooms (medic tents, assembling halls, cells, an oratory…) flesh out the larger complex.
    const extras = shuffle(r, HANDMADE_EXTRAS).slice(0, int(r, 2, 4))
    for (const ex of extras) {
      const room = mk(ex, roomTypeName(ex, r))
      join(pick(r, [hall, barracks, store, armory]), room)
    }
    // a couple of plain chambers + the odd cross-link, so the interior is a network, not a tree.
    for (let i = 0; i < int(r, 1, 3); i++) join(pick(r, rooms), mk('chamber', pick(r, ROOM_NAMES)))
    if (rooms.length > 5 && chance(r, 0.7)) join(pick(r, rooms), pick(r, rooms))
    entranceIds.push(gate.id, service.id)
  } else {
    // ── ORGANIC: the graph grammar (see dungeonGrammar) grows a natural cave / warren ──
    const e = new Engine(dungeonGrammar(dungeonType, dseed))
    e.run()
    const out = e.graph
    const caveNodes = out.nodes
      .filter((n) => n.label === 'Cave' || n.label === 'Mouth')
      .sort((a, b) => {
        const ta = Number((a.props as { tier?: number }).tier ?? 0)
        const tb = Number((b.props as { tier?: number }).tier ?? 0)
        return ta - tb
      })
    const names = shuffle(r, ROOM_NAMES)
    const byEngineId = new Map<string, WRoom>()
    caveNodes.forEach((n, i) => {
      const isMouth = n.label === 'Mouth'
      const deepest = i === caveNodes.length - 1
      const roomType = deepest ? 'deep-chamber' : dungeonType === 'warren' && chance(r, 0.4) ? 'nest' : 'chamber'
      const room = mk(
        roomType,
        names[i % names.length] + (i >= names.length ? ` (deeper ${Math.floor(i / names.length) + 1})` : ''),
        isMouth,
      )
      byEngineId.set(n.id, room)
    })
    for (const ed of out.edges) {
      if (ed.label !== 'corridor') continue
      const a = byEngineId.get(ed.source)
      const b = byEngineId.get(ed.target)
      if (a && b) join(a, b)
    }
    // a warren is a burrow with several mouths; a cave usually one, sometimes a second sink-hole.
    const mouthRoom = rooms.find((rm) => rm.entrance) ?? rooms[0]
    if (mouthRoom) entranceIds.push(mouthRoom.id)
    const extraMouths = dungeonType === 'warren' ? int(r, 1, 2) : chance(r, 0.3) ? 1 : 0
    const candidates = shuffle(
      r,
      rooms.filter((rm) => !rm.entrance && !BOSS_ROOMTYPES.has(rm.roomType ?? '')),
    )
    for (let i = 0; i < extraMouths && i < candidates.length; i++) {
      candidates[i].entrance = true
      entranceIds.push(candidates[i].id)
    }
    // a loop or two so it is not a pure tree
    for (let i = 0; i < (dungeonType === 'warren' ? 2 : 1) && rooms.length > 3; i++)
      join(pick(r, rooms), pick(r, rooms))
  }

  if (!entranceIds.length && rooms.length) entranceIds.push(rooms[0].id)
  assignDungeonDepth(rooms, entranceIds)
  // congregate monsters by room type (size keyed to the room); leave the boss room for the resident.
  for (const rm of rooms) {
    if (BOSS_ROOMTYPES.has(rm.roomType ?? '')) continue
    const d = pickDenizens(dungeonType, rm.roomType ?? 'chamber', r)
    if (d) rm.denizens = d
  }
  return rooms
}
