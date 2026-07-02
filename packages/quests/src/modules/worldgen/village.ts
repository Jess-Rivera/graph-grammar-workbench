import type { Grammar } from 'graph-grammar'
import { grammar, rule, pn, pe, rn, re, lit, incProp, emptyGraph, makeNode } from 'graph-grammar'
import { pick, int, chance, shuffle } from './rng.ts'
import type { Access, ResourceKind, WActor, WFaction, WLocation, WTraits, PerilType, WorldOpts } from './index.ts'
import type { DungeonType } from './dungeon.ts'

// ============================================================================
// VILLAGE / SETTLEMENT GENERATION (the huge world's map + base population).
//
// A large world is several REGIONS of settlements joined by roads. Each settlement is SEEDED by a
// resource (an iron mine, good farmland, a fishery) and GROWN by an age × resource DEVELOPMENT
// predicate: a young or poor place stalls at a handful of buildings (a hamlet); an old, rich one
// sprawls into a town/keep with the folk to staff it. Wilds connect the settlements; dungeons hang off
// the wilds (their rooms grown by ./dungeon.ts). Returns what the fixed MAP + NPCS would, so the rest
// of generateWorld (folk, venues, relationships, knowledge, vaults, …) runs over it unchanged.
//
// The shared world CONTENT it draws on (factions, desires, a trait-roller, worker names, terrain
// perils) is passed in as `deps` so this module stays a leaf — it never imports runtime values from
// the orchestrator, so there is no import cycle.
// ============================================================================

/** Shared world content the village generator needs, injected by the orchestrator (index.ts). */
export interface VillageDeps {
  factions: ReadonlyArray<WFaction>
  desires: Record<string, readonly string[]>
  /** Mundane, human wants for ordinary commoners (a roof, a debt paid, kin kept safe) — kept SEPARATE
   *  from the grand faction-bent desires so an ordinary blacksmith of a grim faction doesn't "want to
   *  rule the ash" and then read absurdly when cast as a rescued captive or a trusted companion. */
  folkDesires: readonly string[]
  rollTraits: (r: () => number) => WTraits
  workerNames: readonly string[]
  perils: Record<string, ReadonlyArray<readonly [PerilType, string]>>
}

// how RICH each resource is — feeds the development predicate (richer seed → faster-growing settlement).
const RESOURCE_RICHNESS: Record<ResourceKind, number> = {
  iron: 4,
  trade: 4,
  farmland: 3,
  fishery: 3,
  timber: 2,
  coal: 2,
  stone: 2,
  none: 0,
}
const REGION_NAMES = [
  'the Marches of Vael',
  'the Ashen Reach',
  'the Iron Hills',
  'the Sunder Fens',
  'the Pale Wolds',
  'the Greymoor',
  'the Drowned Coast',
  'the Thornlands',
]
const PLACE_CORE = [
  'Ash',
  'Black',
  'Brack',
  'Cold',
  'Dun',
  'East',
  'Fen',
  'Grey',
  'Hart',
  'Holl',
  'Iron',
  'Kings',
  'Long',
  'Mere',
  'North',
  'Oak',
  'Pine',
  'Red',
  'Salt',
  'Stone',
  'Thorn',
  'West',
  'Winter',
  'Wold',
  'Crow',
  'Elk',
  'Moss',
  'Raven',
  'Stag',
  'Yarrow',
]
const PLACE_TAIL = [
  'bury',
  'combe',
  'dale',
  'field',
  'ford',
  'gate',
  'hollow',
  'mere',
  'moor',
  'stead',
  'ton',
  'vale',
  'watch',
  'well',
  'wick',
  'worth',
  'reach',
  'crag',
  'fell',
  'holt',
  'barrow',
  'cross',
]
const WILD_KINDS_POOL = ['wilds', 'wilds', 'wood', 'marsh', 'shore', 'wilds', 'crossing'] as const
const PATRON_TITLES = [
  'Reeve',
  'Warden',
  'Factor',
  'Magister',
  'Captain',
  'Elder',
  'Provost',
  'Bailiff',
  'Steward',
  'Marshal',
  'Hetman',
  'Abbess',
]
const COMMON_TRADES = [
  'cooper',
  'carter',
  'fisher',
  'shepherd',
  'weaver',
  'tanner',
  'potter',
  'thatcher',
  'drover',
  'miller’s lad',
  'goodwife',
  'foundling',
  'ferryman',
  'charcoal-burner',
]
const FOE_PREFIX = [
  'Gravewing',
  'the Drowned',
  'the Mire',
  'Caul',
  'the Pale',
  'Bonegnaw',
  'the Hollow',
  'Ashmaw',
  'the Rusted',
  'Blightroot',
  'the Sunken',
  'Marrow',
]
const FOE_TAIL = [
  'bonelord',
  'King',
  'Witch',
  'the Red',
  'Reaver',
  'Wretch',
  'Knight',
  'Beast',
  'Warlock',
  'Thing',
  'Drake',
  'Hag',
]

const clampDev = (n: number) => Math.max(0, Math.min(5, Math.round(n)))

/** The world / village generation expressed as a GRAPH GRAMMAR — phases the engine grows in priority
 *  order until it reaches a STEADY STATE (every rule capped, so growth terminates):
 *
 *   1. SEED        — the `World` opens a handful of `Region`s.
 *   2. SPRINKLE    — each region randomly turns up `Resource`s (iron, farmland, a fishery, timber…),
 *                    each with a `richness`; the spread is uneven, so some regions are resource-rich and
 *                    others barren.
 *   3. SETTLE      — a region FOUNDS a few settlements on unclaimed resources (`found-settlement`); each
 *                    existing settlement then CLAIMS further unclaimed resources IN ITS REGION
 *                    (`claim-resource`), so a settlement works MULTIPLE resources. A settlement in a
 *                    rich region grabs several (a thriving town); one in a barren region works one or
 *                    none (a resource-starved hamlet).
 *   4. CONNECT     — roads link settlements; a settlement with two or more roads becomes a `tradeHub`
 *                    (interconnection) and raises a market.
 *   5. BUILD       — buildings are SEMANTICALLY GATED on what a settlement actually has, in a dependency
 *                    chain: a smithy needs locally-worked iron (or, via trade, a road to an iron-working
 *                    neighbour if the settlement is a trade hub); a farm needs farmland; a mill/granary
 *                    needs a farm; a bakery needs a mill (or imported flour from a neighbour's mill if a
 *                    trade hub); a tavern needs a bakery. No farmland ⇒ no farm ⇒ no mill ⇒ no bakery ⇒
 *                    no tavern — unless trade supplies the missing link. Each link is recorded as a
 *                    `supplies` edge (iron→smithy, farmland→farm, farm→mill, farm→granary, mill→bakery,
 *                    granary→bakery, bakery→tavern), so the graph carries the economic chain — a bakery
 *                    is fed by BOTH its mill and its granary — not just a flag. Then dwellings fill it
 *                    out, more for the resource-rich (`prosper`) so size tracks wealth.
 *   6. CIVIC        — once a settlement is developed enough (gated on `dev`/tier) it MAY raise civic
 *                    institutions — an inn, temple, watch-house, guildhall, townhall, theatre — each on
 *                    a low PROBABILITY, so a hamlet has few and a thriving town several, no two alike. A
 *                    prison is built only where a watch-house can keep it (recorded `guarded_by`).
 *
 *  Loadable engine rules — run it to generate a world. The production `buildHugeWorld` above is the
 *  richer procedural form the quest pipeline binds onto; this grammar is the inspectable distillation. */
export function villageGrammar(): Grammar {
  const start = emptyGraph()
  start.nodes.push(makeNode('World', {}, 0, 0))
  // edge helpers (using the same id on an LHS pattern edge + its RHS twin keeps the engine from DELETING
  // a matched edge — LHS edges absent from the RHS are removed).
  const has = (id: string, a: string, b: string) => re(id, a, b, { label: 'has', directed: true })
  const works = (id: string, a: string, b: string) => re(id, a, b, { label: 'works', directed: true })
  const within = (id: string, a: string, b: string) => re(id, a, b, { label: 'within', directed: true })
  const holds = (id: string, a: string, b: string) => re(id, a, b, { label: 'holds', directed: true })
  // the ECONOMIC supply chain: a `supplies` edge from a producer (a worked Resource, or a building that
  // feeds another) to its consumer — so the graph records that the mill and the granary supply the
  // bakery, the bakery supplies the tavern, the farm supplies the mill, iron supplies the smithy, etc.
  const supplies = (id: string, a: string, b: string) => re(id, a, b, { label: 'supplies', directed: true })
  // a civic relation: the town watch KEEPS the gaol (prison guarded_by watch-house).
  const guardedBy = (id: string, a: string, b: string) => re(id, a, b, { label: 'guarded_by', directed: true })
  const roadRe = (id: string, a: string, b: string) => re(id, a, b, { label: 'road', directed: false })
  const roadPe = (id: string, a: string, b: string) => pe(id, a, b, { label: 'road', anyDirection: true })

  const seedRegion = rule({
    name: 'seed-region',
    description: 'The world opens a new region of open country.',
    priority: 100,
    maxApplications: 3,
    lhs: { nodes: [pn('w', 'World')], edges: [] },
    rhs: {
      nodes: [rn('w', 'World', { mapFrom: 'w' }), rn('reg', 'Region', {})],
      edges: [re('e', 'w', 'reg', { label: 'contains', directed: true })],
    },
  })

  // ── 2. SPRINKLE — resources land unevenly across regions (rich vs barren). Caps differ by kind, so
  //    farmland/timber are common and iron/trade rare; `richness` seeds how far a settlement prospers. ──
  const sprinkle = (name: string, kind: ResourceKind, prob: number, max: number) =>
    rule({
      name: `sprinkle-${name}`,
      description: `A ${name} (richness ${RESOURCE_RICHNESS[kind]}) is found in a region.`,
      priority: 80,
      probability: prob,
      maxApplications: max,
      lhs: { nodes: [pn('reg', 'Region')], edges: [] },
      rhs: {
        nodes: [
          rn('reg', 'Region', { mapFrom: 'reg' }),
          rn('res', 'Resource', { setProps: { kind: lit(kind), richness: lit(RESOURCE_RICHNESS[kind]) } }),
        ],
        edges: [has('e', 'reg', 'res')],
      },
    })

  // ── 3. SETTLE — found a bounded number of settlements, then existing ones CLAIM further resources in
  //    their own region (multi-resource settlements; rich regions breed rich towns, barren ones hamlets). ──
  const found = rule({
    name: 'found-settlement',
    description: 'Folk settle in a region to work an unclaimed resource — a new settlement (capped).',
    priority: 60,
    maxApplications: 12,
    lhs: {
      nodes: [pn('reg', 'Region'), pn('res', 'Resource', { predicates: [{ key: 'settled', op: 'absent' }] })],
      edges: [pe('h', 'reg', 'res', { label: 'has', directed: true })],
    },
    rhs: {
      nodes: [
        rn('reg', 'Region', { mapFrom: 'reg' }),
        rn('res', 'Resource', { mapFrom: 'res', setProps: { settled: lit(true) } }),
        rn('s', 'Settlement', { setProps: { dev: lit(0) } }),
      ],
      edges: [has('h', 'reg', 'res'), works('w', 's', 'res'), holds('o', 'reg', 's')],
    },
  })
  const claim = rule({
    name: 'claim-resource',
    description: 'An existing settlement claims another unclaimed resource in its region — it works several.',
    priority: 58,
    probability: 0.75,
    maxApplications: 40,
    lhs: {
      nodes: [
        pn('reg', 'Region'),
        pn('s', 'Settlement'),
        pn('res', 'Resource', { predicates: [{ key: 'settled', op: 'absent' }] }),
      ],
      edges: [
        pe('o', 'reg', 's', { label: 'holds', directed: true }),
        pe('h', 'reg', 'res', { label: 'has', directed: true }),
      ],
    },
    rhs: {
      nodes: [
        rn('reg', 'Region', { mapFrom: 'reg' }),
        rn('s', 'Settlement', { mapFrom: 's' }),
        rn('res', 'Resource', { mapFrom: 'res', setProps: { settled: lit(true) } }),
      ],
      edges: [holds('o', 'reg', 's'), has('h', 'reg', 'res'), works('w', 's', 'res')],
    },
  })

  // ── 4. CONNECT — roads, and a trade hub = a settlement with two or more roads (interconnection). ──
  const road = rule({
    name: 'lay-road',
    description: 'Two settlements are joined by a road.',
    priority: 50,
    probability: 0.5,
    maxApplications: 14,
    lhs: { nodes: [pn('a', 'Settlement'), pn('b', 'Settlement')], edges: [] },
    rhs: {
      nodes: [rn('a', 'Settlement', { mapFrom: 'a' }), rn('b', 'Settlement', { mapFrom: 'b' })],
      edges: [roadRe('r', 'a', 'b')],
    },
  })
  const tradeHub = rule({
    name: 'mark-trade-hub',
    description: 'A settlement on two or more roads is a TRADE HUB (well-connected) and raises a market.',
    priority: 46,
    maxApplications: 6,
    lhs: {
      nodes: [
        pn('s', 'Settlement', { predicates: [{ key: 'tradeHub', op: 'absent' }] }),
        pn('n1', 'Settlement'),
        pn('n2', 'Settlement'),
      ],
      edges: [roadPe('r1', 's', 'n1'), roadPe('r2', 's', 'n2')],
    },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's', setProps: { tradeHub: lit(true) } }),
        rn('n1', 'Settlement', { mapFrom: 'n1' }),
        rn('n2', 'Settlement', { mapFrom: 'n2' }),
        rn('m', 'Building', { setProps: { type: lit('market') } }),
      ],
      edges: [roadRe('r1', 's', 'n1'), roadRe('r2', 's', 'n2'), within('mw', 's', 'm')],
    },
  })

  // ── 5. BUILD — a semantic dependency chain. Each rule MATCHES the prerequisite (a worked resource, or
  //    a prerequisite building) and a per-settlement flag that is still absent, then raises the building
  //    and sets the flag. So the chain only advances where its inputs exist. ──
  const buildOnResource = (name: string, type: string, flag: string, kind: ResourceKind, priority: number) =>
    rule({
      name,
      description: `A ${type} is raised where the settlement works ${kind}.`,
      priority,
      lhs: {
        nodes: [
          pn('s', 'Settlement', { predicates: [{ key: flag, op: 'absent' }] }),
          pn('res', 'Resource', { predicates: [{ key: 'kind', op: 'eq', value: kind }] }),
        ],
        edges: [pe('w', 's', 'res', { label: 'works', directed: true })],
      },
      rhs: {
        nodes: [
          rn('s', 'Settlement', { mapFrom: 's', setProps: { [flag]: lit(true) } }),
          rn('res', 'Resource', { mapFrom: 'res' }),
          rn('b', 'Building', { setProps: { type: lit(type) } }),
        ],
        // the worked resource SUPPLIES the building it feeds (iron → smithy, farmland → farm).
        edges: [works('w', 's', 'res'), within('bw', 's', 'b'), supplies('sup', 'res', 'b')],
      },
    })
  const buildOnBuilding = (name: string, type: string, flag: string, prereq: string, priority: number, prob?: number) =>
    rule({
      name,
      description: `A ${type} is raised where the settlement already has a ${prereq}.`,
      priority,
      ...(prob !== undefined ? { probability: prob } : {}),
      lhs: {
        nodes: [
          pn('s', 'Settlement', { predicates: [{ key: flag, op: 'absent' }] }),
          pn('p', 'Building', { predicates: [{ key: 'type', op: 'eq', value: prereq }] }),
        ],
        edges: [pe('pw', 's', 'p', { label: 'within', directed: true })],
      },
      rhs: {
        nodes: [
          rn('s', 'Settlement', { mapFrom: 's', setProps: { [flag]: lit(true) } }),
          rn('p', 'Building', { mapFrom: 'p' }),
          rn('b', 'Building', { setProps: { type: lit(type) } }),
        ],
        // the prerequisite building SUPPLIES the one it feeds (farm → mill, farm → granary, mill →
        // bakery, bakery → tavern) — the economic chain is recorded as an edge, not just gated on.
        edges: [within('pw', 's', 'p'), within('bw', 's', 'b'), supplies('sup', 'p', 'b')],
      },
    })
  // local-input buildings
  const smithy = buildOnResource('build-smithy', 'smithy', 'hasSmithy', 'iron', 44)
  const farm = buildOnResource('build-farm', 'farm', 'hasFarm', 'farmland', 42)
  const mill = buildOnBuilding('build-mill', 'mill', 'hasMill', 'farm', 40)
  const granary = buildOnBuilding('build-granary', 'granary', 'hasGranary', 'farm', 39, 0.6)
  const bakery = buildOnBuilding('build-bakery', 'bakery', 'hasBakery', 'mill', 38)
  const tavern = buildOnBuilding('build-tavern', 'tavern', 'hasTavern', 'bakery', 36, 0.8)
  // TRADE EXCEPTIONS (loose) — a well-connected trade hub can substitute a neighbour's input for a
  // missing local one: forge with imported iron, or bake with imported flour.
  const smithyTrade = rule({
    name: 'build-smithy-by-trade',
    description:
      'A trade hub with no local iron forges anyway, importing ore along a road from an iron-working neighbour.',
    priority: 34,
    probability: 0.6,
    lhs: {
      nodes: [
        pn('s', 'Settlement', {
          predicates: [
            { key: 'hasSmithy', op: 'absent' },
            { key: 'tradeHub', op: 'exists' },
          ],
        }),
        pn('n', 'Settlement'),
        pn('res', 'Resource', { predicates: [{ key: 'kind', op: 'eq', value: 'iron' }] }),
      ],
      edges: [roadPe('rd', 's', 'n'), pe('w', 'n', 'res', { label: 'works', directed: true })],
    },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's', setProps: { hasSmithy: lit(true) } }),
        rn('n', 'Settlement', { mapFrom: 'n' }),
        rn('res', 'Resource', { mapFrom: 'res' }),
        rn('b', 'Building', { setProps: { type: lit('smithy'), supply: lit('traded') } }),
      ],
      // the neighbour's iron SUPPLIES this smithy along the road — a cross-settlement, traded supply.
      edges: [roadRe('rd', 's', 'n'), works('w', 'n', 'res'), within('bw', 's', 'b'), supplies('sup', 'res', 'b')],
    },
  })
  const bakeryTrade = rule({
    name: 'build-bakery-by-trade',
    description: 'A trade hub with no local mill bakes anyway, importing flour along a road from a milling neighbour.',
    priority: 33,
    probability: 0.4,
    lhs: {
      nodes: [
        pn('s', 'Settlement', {
          predicates: [
            { key: 'hasBakery', op: 'absent' },
            { key: 'tradeHub', op: 'exists' },
          ],
        }),
        pn('n', 'Settlement'),
        pn('p', 'Building', { predicates: [{ key: 'type', op: 'eq', value: 'mill' }] }),
      ],
      edges: [roadPe('rd', 's', 'n'), pe('pw', 'n', 'p', { label: 'within', directed: true })],
    },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's', setProps: { hasBakery: lit(true) } }),
        rn('n', 'Settlement', { mapFrom: 'n' }),
        rn('p', 'Building', { mapFrom: 'p' }),
        rn('b', 'Building', { setProps: { type: lit('bakery'), supply: lit('traded') } }),
      ],
      // the neighbour's mill SUPPLIES this bakery with flour along the road — a traded supply.
      edges: [roadRe('rd', 's', 'n'), within('pw', 'n', 'p'), within('bw', 's', 'b'), supplies('sup', 'p', 'b')],
    },
  })
  // THE SECOND SUPPLIER — where a settlement has BOTH a granary and a bakery, the granary also supplies
  // the bakery (stored grain), so the bread chain is fed by mill AND granary together (the bakery is
  // marked `grainStocked` so this records once). Fires after the buildings are raised (lower priority).
  const granaryToBakery = rule({
    name: 'supply-granary-to-bakery',
    description: 'A granary and a bakery in the same settlement: the granary supplies the bakery with stored grain.',
    priority: 35,
    maxApplications: 40,
    lhs: {
      nodes: [
        pn('s', 'Settlement'),
        pn('g', 'Building', { predicates: [{ key: 'type', op: 'eq', value: 'granary' }] }),
        pn('bk', 'Building', {
          predicates: [
            { key: 'type', op: 'eq', value: 'bakery' },
            { key: 'grainStocked', op: 'absent' },
          ],
        }),
      ],
      edges: [
        pe('gw', 's', 'g', { label: 'within', directed: true }),
        pe('bw', 's', 'bk', { label: 'within', directed: true }),
      ],
    },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's' }),
        rn('g', 'Building', { mapFrom: 'g' }),
        rn('bk', 'Building', { mapFrom: 'bk', setProps: { grainStocked: lit(true) } }),
      ],
      edges: [within('gw', 's', 'g'), within('bw', 's', 'bk'), supplies('sup', 'g', 'bk')],
    },
  })
  // dwellings — size tracks WEALTH: one dwelling per resource a settlement works (each resource is
  // `developed` once), so an 8-resource town sprawls while a 1-resource hamlet stays tiny.
  const prosper = rule({
    name: 'prosper',
    description: 'A settlement raises a dwelling for each resource it works (one per resource) — size tracks wealth.',
    priority: 20,
    probability: 0.85,
    maxApplications: 80,
    lhs: {
      nodes: [
        pn('s', 'Settlement', { predicates: [{ key: 'dev', op: 'lt', value: 8 }] }),
        pn('res', 'Resource', { predicates: [{ key: 'developed', op: 'absent' }] }),
      ],
      edges: [pe('w', 's', 'res', { label: 'works', directed: true })],
    },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's', setProps: { dev: incProp('s', 'dev', 1) } }),
        rn('res', 'Resource', { mapFrom: 'res', setProps: { developed: lit(true) } }),
        rn('b', 'Building', { setProps: { type: lit('house') } }),
      ],
      edges: [works('w', 's', 'res'), within('bw', 's', 'b')],
    },
  })
  const dwell = rule({
    name: 'grow-dwelling',
    description: 'Even a resource-poor settlement raises one or two dwellings (a small floor for a hamlet).',
    priority: 18,
    probability: 0.7,
    maxApplications: 40,
    lhs: { nodes: [pn('s', 'Settlement', { predicates: [{ key: 'dev', op: 'lt', value: 2 }] })], edges: [] },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's', setProps: { dev: incProp('s', 'dev', 1) } }),
        rn('b', 'Building', { setProps: { type: lit('house') } }),
      ],
      edges: [within('bw', 's', 'b')],
    },
  })

  // ── 6. CIVIC STRUCTURES — the institutions a settlement raises once it is developed ENOUGH to want
  //    and afford them, gated on `dev` (tier) with a low PROBABILITY so they are an occasional flourish,
  //    not a fixture: a hamlet gets little, a thriving town may sport several, and no two are alike.
  //    Fire below `prosper`/`dwell` (priority < 18) so `dev` has reached its final value first. Each is
  //    flag-gated per settlement (built at most once). ──
  const civic = (name: string, type: string, flag: string, minDev: number, priority: number, prob: number) =>
    rule({
      name: `build-${name}`,
      description: `A ${type} is raised in a settlement developed enough (dev ≥ ${minDev}) to want one — an occasional civic flourish, scaled to the settlement's tier.`,
      priority,
      probability: prob,
      maxApplications: 30,
      lhs: {
        nodes: [
          pn('s', 'Settlement', {
            predicates: [
              { key: flag, op: 'absent' },
              { key: 'dev', op: 'gte', value: minDev },
            ],
          }),
        ],
        edges: [],
      },
      rhs: {
        nodes: [
          rn('s', 'Settlement', { mapFrom: 's', setProps: { [flag]: lit(true) } }),
          rn('b', 'Building', { setProps: { type: lit(type) } }),
        ],
        edges: [within('bw', 's', 'b')],
      },
    })
  // tier-scaled: an inn comes early; a guildhall/townhall want a real town; a theatre only the richest.
  const inn = civic('inn', 'inn', 'hasInn', 2, 17, 0.55)
  const temple = civic('temple', 'temple', 'hasTemple', 3, 16, 0.4)
  const watchHouse = civic('watch-house', 'watch-house', 'hasWatch', 3, 15, 0.45)
  const guildhall = civic('guildhall', 'guildhall', 'hasGuild', 4, 14, 0.4)
  const townhall = civic('townhall', 'townhall', 'hasTownhall', 5, 13, 0.35)
  const theatre = civic('theatre', 'theatre', 'hasTheatre', 6, 11, 0.3)
  // a PRISON wants a town watch to keep it — built only where a watch-house already stands (and the town
  // is sizeable), and recorded `guarded_by` it. Semantic dependency, like the building supply chain.
  const prison = rule({
    name: 'build-prison',
    description:
      'A gaol is raised where a town watch can keep it (a watch-house stands, dev ≥ 5) — guarded_by the watch.',
    priority: 12,
    probability: 0.4,
    maxApplications: 20,
    lhs: {
      nodes: [
        pn('s', 'Settlement', {
          predicates: [
            { key: 'hasPrison', op: 'absent' },
            { key: 'dev', op: 'gte', value: 5 },
          ],
        }),
        pn('w', 'Building', { predicates: [{ key: 'type', op: 'eq', value: 'watch-house' }] }),
      ],
      edges: [pe('ww', 's', 'w', { label: 'within', directed: true })],
    },
    rhs: {
      nodes: [
        rn('s', 'Settlement', { mapFrom: 's', setProps: { hasPrison: lit(true) } }),
        rn('w', 'Building', { mapFrom: 'w' }),
        rn('b', 'Building', { setProps: { type: lit('prison') } }),
      ],
      edges: [within('ww', 's', 'w'), within('bw', 's', 'b'), guardedBy('gb', 'b', 'w')],
    },
  })

  return grammar(
    'village · seed → sprinkle → settle (multi-resource) → connect → semantic build chain → civic',
    [
      seedRegion,
      sprinkle('iron-mine', 'iron', 0.5, 3),
      sprinkle('trade-road', 'trade', 0.3, 2),
      sprinkle('farmland', 'farmland', 0.6, 6),
      sprinkle('fishery', 'fishery', 0.45, 3),
      sprinkle('timberwood', 'timber', 0.5, 4),
      sprinkle('quarry', 'stone', 0.4, 3),
      sprinkle('coal-seam', 'coal', 0.35, 2),
      sprinkle('barren-moor', 'none', 0.4, 3),
      found,
      claim,
      road,
      tradeHub,
      smithy,
      farm,
      mill,
      granary,
      bakery,
      tavern,
      smithyTrade,
      bakeryTrade,
      granaryToBakery,
      prosper,
      dwell,
      inn,
      temple,
      watchHouse,
      guildhall,
      townhall,
      theatre,
      prison,
    ],
    start,
    { strategy: 'priority', maxSteps: -1, maxNodes: 260, seed: 1 },
  )
}

/** Procedurally grow a large world's LOCATIONS and base ACTORS: several regions of resource-seeded
 *  settlements grown by an age/development predicate, the wilds that link them, and the dungeons/ruins
 *  that host the engine-grown rooms. */
export function buildHugeWorld(
  r: () => number,
  opts: Required<Pick<WorldOpts, 'settlements' | 'dungeons'>>,
  deps: VillageDeps,
): { locations: WLocation[]; baseActors: WActor[] } {
  const { factions, desires, folkDesires, rollTraits, workerNames, perils } = deps
  const locations: WLocation[] = []
  const baseActors: WActor[] = []
  const usedNames = new Set<string>()
  const placeName = (): string => {
    for (let t = 0; t < 60; t++) {
      const n = `${pick(r, PLACE_CORE)}${pick(r, PLACE_TAIL)}`
      if (!usedNames.has(n)) {
        usedNames.add(n)
        return n
      }
    }
    return `${pick(r, PLACE_CORE)}${pick(r, PLACE_TAIL)}-${usedNames.size}`
  }
  const RESOURCES: ResourceKind[] = [
    'iron',
    'farmland',
    'fishery',
    'timber',
    'stone',
    'trade',
    'none',
    'none',
    'farmland',
  ]
  const regionCount = Math.max(3, Math.round(opts.settlements / 6))
  const regions = shuffle(r, REGION_NAMES).slice(0, regionCount)
  const settlementsByRegion: WLocation[][] = regions.map(() => [])
  let sid = 0
  let aid = 0

  // 1) SETTLEMENTS — each seeded by a resource, aged, and grown to a development tier.
  for (let i = 0; i < opts.settlements; i++) {
    const region = regions[i % regionCount]
    const resource = pick(r, RESOURCES)
    const age = int(r, 1, 7)
    const development = clampDev((age + RESOURCE_RICHNESS[resource]) / 2 + (chance(r, 0.2) ? 1 : 0))
    const kind =
      development >= 4
        ? chance(r, 0.4)
          ? 'keep'
          : 'town'
        : development >= 2
          ? chance(r, 0.5)
            ? 'town'
            : 'village'
          : 'village'
    const raw = placeName()
    const label =
      kind === 'keep'
        ? `${raw} hold`
        : kind === 'town'
          ? `the town of ${raw}`
          : development <= 1
            ? `the hamlet of ${raw}`
            : `the village of ${raw}`
    const access: Access = kind === 'keep' ? (chance(r, 0.5) ? 'guarded' : 'open') : 'open'
    const loc: WLocation = {
      id: `s${sid++}`,
      name: label,
      kind,
      access,
      leadsTo: [],
      region,
      resource,
      age,
      development,
    }
    locations.push(loc)
    settlementsByRegion[i % regionCount].push(loc)

    // base named folk, scaled by development (a bigger place has more patrons + commoners)
    const patrons = development >= 4 ? int(r, 2, 3) : development >= 2 ? int(r, 1, 2) : chance(r, 0.6) ? 1 : 0
    const commons = development >= 4 ? int(r, 2, 4) : development >= 2 ? int(r, 1, 3) : int(r, 1, 2)
    const fac = pick(r, factions).id
    const bentOf = (f: string) => factions.find((x) => x.id === f)?.bent ?? 'order'
    for (let p = 0; p < patrons; p++) {
      baseActors.push({
        id: `hn${aid++}`,
        name: `${pick(r, PATRON_TITLES)} ${pick(r, workerNames)}`,
        kind: 'npc',
        station: 'patron',
        at: loc.id,
        faction: chance(r, 0.7) ? fac : pick(r, factions).id,
        desire: pick(r, desires[bentOf(fac)] ?? desires.order),
        route: [loc.id],
        affinity: int(r, 25, 80),
        traits: rollTraits(r),
      })
    }
    for (let c = 0; c < commons; c++) {
      baseActors.push({
        id: `hn${aid++}`,
        name: `${pick(r, workerNames)} the ${pick(r, COMMON_TRADES)}`,
        kind: 'npc',
        station: 'commoner',
        at: loc.id,
        faction: chance(r, 0.6) ? fac : pick(r, factions).id,
        // ordinary folk get MUNDANE wants — never the grand faction-bent desires (so a commoner cast
        // as a rescued captive or a trusted companion never "wants to rule the ash"). Foes/patrons keep
        // the grand ones (set elsewhere). See VillageDeps.folkDesires.
        desire: pick(r, folkDesires),
        route: [loc.id],
        affinity: int(r, 15, 70),
        traits: rollTraits(r),
      })
    }
  }

  // 2) ROADS — link settlements within each region along a chain + a few cross-links; bridge regions.
  for (const group of settlementsByRegion) {
    for (let i = 1; i < group.length; i++) link(group[i - 1], group[i])
    for (let i = 0; i < group.length; i++) if (chance(r, 0.4) && group.length > 2) link(group[i], pick(r, group))
  }
  for (let i = 1; i < settlementsByRegion.length; i++) {
    const a = settlementsByRegion[i - 1]
    const b = settlementsByRegion[i]
    if (a.length && b.length) link(pick(r, a), pick(r, b))
  }

  // 3) WILDS — connective dangerous country, each hung off a settlement (and carrying a typed peril).
  let wid = 0
  const wildCount = Math.round(opts.settlements * 0.5)
  const wilds: WLocation[] = []
  for (let i = 0; i < wildCount; i++) {
    const kind = pick(r, WILD_KINDS_POOL)
    const w: WLocation = {
      id: `w${wid++}`,
      name: `the ${pick(r, PLACE_CORE)}${pick(r, ['moor', 'fells', 'wood', 'fen', 'wastes', 'reach', 'coast'])}`,
      kind,
      access: 'open',
      leadsTo: [],
      region: locations[i % locations.length]?.region,
    }
    const pool = perils[kind]
    if (pool) {
      const [type, name] = pick(r, pool)
      w.perilType = type
      w.peril = name
    }
    wilds.push(w)
    locations.push(w)
    const anchor = pick(
      r,
      locations.filter((l) => l.kind !== 'venue' && l !== w),
    )
    if (anchor) link(w, anchor)
  }

  // 4) DUNGEONS — placed off the wilds, each a TYPE that shapes its rooms: natural caves/warrens
  // (organic, small) are the common find; handmade lairs/fortresses/crypts are the rarer, larger prizes.
  const DUNGEON_TYPE_POOL: DungeonType[] = ['cave', 'cave', 'warren', 'lair', 'fortress', 'crypt']
  for (let i = 0; i < opts.dungeons; i++) {
    const dungeonType = pick(r, DUNGEON_TYPE_POOL)
    const kind = dungeonType === 'cave' || dungeonType === 'warren' ? 'ruin' : 'prison'
    const name =
      dungeonType === 'cave'
        ? `the ${pick(r, PLACE_CORE)} ${pick(r, ['caverns', 'grotto', 'deep', 'hollows'])}`
        : dungeonType === 'warren'
          ? `the ${pick(r, PLACE_CORE)} ${pick(r, ['warren', 'burrows', 'tunnels'])}`
          : dungeonType === 'crypt'
            ? `the ${pick(r, PLACE_CORE)} ${pick(r, ['crypt', 'barrow', 'catacombs', 'tombs'])}`
            : dungeonType === 'fortress'
              ? `${pick(r, PLACE_CORE)}${pick(r, ['hold', 'gard', 'keep'])}, a fallen fortress`
              : `the lair of ${pick(r, FOE_PREFIX)} ${pick(r, FOE_TAIL)}`
    const d: WLocation = { id: `d${i}`, name, kind, access: 'locked', leadsTo: [], dungeonType }
    locations.push(d)
    const host = wilds.length
      ? pick(r, wilds)
      : pick(
          r,
          locations.filter((l) => l.kind !== 'venue'),
        )
    if (host) link(d, host)
  }

  // 5) FOES — one resident per dungeon + a few roamers in the wilds.
  const dungeons = locations.filter((l) => l.kind === 'ruin' || l.kind === 'prison')
  for (const d of dungeons) {
    baseActors.push({
      id: `hf${aid++}`,
      name: `${pick(r, FOE_PREFIX)} ${pick(r, FOE_TAIL)}`,
      kind: 'foe',
      at: d.id,
      faction: pick(r, factions).id,
      desire: pick(r, desires.conquest),
      route: [d.id],
      traits: rollTraits(r),
    })
  }
  for (let i = 0; i < Math.round(opts.dungeons * 0.7) && wilds.length; i++) {
    const home = pick(r, wilds)
    baseActors.push({
      id: `hf${aid++}`,
      name: `${pick(r, FOE_PREFIX)} ${pick(r, FOE_TAIL)}`,
      kind: 'foe',
      at: home.id,
      faction: pick(r, factions).id,
      desire: pick(r, desires.conquest),
      route: [home.id],
      traits: rollTraits(r),
    })
  }

  function link(a: WLocation, b: WLocation) {
    if (a === b) return
    if (!a.leadsTo.includes(b.id)) a.leadsTo.push(b.id)
    if (!b.leadsTo.includes(a.id)) b.leadsTo.push(a.id)
  }

  return { locations, baseActors }
}
