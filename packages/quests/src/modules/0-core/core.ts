import type { Grammar, PropExpr } from 'graph-grammar'
import { grammar, lit } from 'graph-grammar'
import type { Capability } from '../types.ts'
import {
  seededSpineAxiom,
  coreScaffold,
  expandStage,
  resolveSlot,
  subSlotLabel,
  roleProps,
  addRoleFlag,
  type StageKey,
} from '../kit.ts'
import {
  generateWorld,
  bindQuest,
  questWorldStart,
  counterOffer,
  questRoute,
  type ControlConfig,
} from '../worldgen/index.ts'
import { resolveSpine } from '../morphology.ts'

// ============================================================================
// CORE archetype factory — shared by the one-archetype-per-file cores in this
// folder (rescue.ts, fetch.ts, …). Each core fires once to SEED the world (a
// Giver that `gives` the opening step, the start Location, and the goal `target`
// entity) and lay the bare stage spine. The narrative-technique layers reify the
// stages with atomic beats; the climax GOAL beats (4-climax) match this core's
// seeded target. A bare core alone still yields a valid Start→…→End quest with a
// giver and a target (stages collapse to generic transitions). Archetypes are
// drawn from the Big List of RPG Plots.
// ============================================================================

export interface CoreDescriptor {
  key: string
  title: string
  /** The quest pattern tag stamped on every node (rescue/fetch/…). */
  pattern: string
  requires: Capability[]
  /** Build the core grammar against the world generated at `seed` (default 7) — the
   *  giver / home / target / objective and any seeded relationship facts (e.g. a
   *  tragic bond) are drawn from that world, so every seed yields a different,
   *  internally-coherent quest premise. The run seed matches the world seed. */
  build: (seed?: number) => Grammar
}

export function core(d: {
  key: string
  title: string
  pattern: string
  /** Target STRUCTURE: the goal entity's label + role (+ any extra props like
   *  threat). Its NAME, plus the giver / home / objective / goals / bond, come from
   *  the generated WORLD (worldgen.ts) so the quest reifies against real world state. */
  target: { label: 'Foe' | 'Item' | 'NPC' | 'Location'; role: string; props?: Record<string, PropExpr> }
  description: string
  /** Per-archetype override of the complexity-control dials (min/maxComplications). Lets a quiet,
   *  domestic archetype (e.g. provision — making bread) run LEAN, free of the faction-politics and
   *  travel setbacks the default floor would otherwise force onto it. Merged over DEFAULT_CONTROL. */
  control?: Partial<ControlConfig>
  /** Refine coarse stages into ordered SUB-stages (multi-level depth). e.g.
   *  `{ exposition: ['scene','lore','wrong'] }` gives a lore-heavy quest a layered
   *  exposition. A refined stage becomes sole-consumer'd (so expandStage wins it) and
   *  its sub-slots are filled by beats addressed to them (slotLabel) or collapsed. */
  refine?: Partial<Record<StageKey, string[]>>
}): CoreDescriptor {
  const G = `core: ${d.pattern}`
  return {
    key: d.key,
    title: d.title,
    pattern: d.pattern,
    requires: [], // cores are substrate; the climax goal beats carry the combat/stealth gates
    build: (seed = 7) => {
      // Generate the world ONCE, so the SAME instance backs both the binding (premise
      // selection) and the start substrate (the world graph the quest is woven into). This is the
      // large grammar-grown MEGA WORLD by default (see generateWorld; env `SMALL_WORLD` opts out).
      // Pass the per-archetype control override so the WORLD-CHARACTER drama rolls (grudges,
      // coveting, tragic ties, …) honour the same dials as the quest twists. At defaults: no change.
      const world = generateWorld(seed, { control: d.control })
      const b = bindQuest(world, d.pattern)
      // Stage refinement: each refined stage is expanded into its sub-slot chain and
      // sole-consumer'd (so expandStage wins instead of the resolver), with a collapser
      // per sub-slot for the levels no beat fills.
      // Default morphology refinement applied to EVERY archetype: denouement splits into
      // its two functions — HOMEWARD (bear the outcome home / reach safety) then SETTLEMENT
      // (the reckoning: reward, fallout, new normal). Per-archetype `d.refine` adds more
      // (investigate/explore split exposition into scene→lore→wrong).
      const refine: Partial<Record<StageKey, string[]>> = { denouement: ['homeward', 'settlement'], ...d.refine }
      const refined = Object.entries(refine) as Array<[StageKey, string[]]>
      const refineRules = refined.flatMap(([st, subs]) => [
        expandStage(st, G, subs),
        // low-weight (1) sub-slot collapsers — only a fallback for a level whose grounded
        // beat (weight 5) genuinely can't match (e.g. no folk at the home); otherwise the
        // grounded beat reliably wins and the level fills.
        ...subs.map((sub) => resolveSlot(subSlotLabel(st, sub), st, G, 1)),
      ])
      // The real map route home → … → the target's location (empty when on-the-spot).
      const route = questRoute(world, b.homeId, b.routeDestId ?? b.targetId)
      // The COMPLEXITY-CONTROL knob is seeded as an injectable world-state default by
      // `questWorldStart` (worldgen's `controlNode`), not computed here — its dials
      // (min/maxComplications, …) live on the graph for any developer to adjust. The route
      // and mandatory complication beats read it to weave in at least `minComplications`
      // coherent setbacks per quest.
      return grammar(
        `core · ${d.title}`,
        [
          seededSpineAxiom({
            group: G,
            pattern: d.pattern,
            description: d.description,
            objective: b.objective,
            giver: b.giver,
            startLocation: b.home,
            goals: b.goals,
            bond: b.bond,
            access: b.access,
            rival: b.rival,
            consequence: b.consequence,
            // No whose-side counter-offer on a purely economic errand — a bread/provision order
            // carries no faction rivalry, whatever the patron's alignment.
            counter: d.pattern === 'provision' ? undefined : counterOffer(world, b.giverId),
            collector: b.collector,
            loudAllowed: b.loudAllowed,
            payAtDest: b.rewardAt === 'destination',
            spine: resolveSpine(d.pattern, seed),
            giverId: b.giverId,
            homeId: b.homeId,
            targetId: b.targetId,
            target: {
              label: d.target.label,
              props: {
                ...roleProps(d.target.role),
                name: lit(b.target),
                // EXTRA role flags from the binding (e.g. a provision craft-theme `craft-weapon`) so a
                // theme-specific layer can MATCH the right chain; plus a free-form `theme` prop.
                ...(b.targetRoles ?? []).reduce((acc, role) => ({ ...acc, ...addRoleFlag(role) }), {}),
                ...(b.theme ? { theme: lit(b.theme) } : {}),
                ...(d.target.props ?? {}),
              },
            },
          }),
          ...coreScaffold(G, { soleConsumer: ['climax', ...refined.map(([st]) => st)] }),
          ...refineRules,
        ],
        // Pass the quest's home + target so the substrate can flag the quest's own places
        // (`questSite`) — the grounded complication beats site their setbacks there, on the
        // path to the goal, not at unrelated corners of the world.
        questWorldStart(world, route, d.control ?? {}, {
          homeId: b.homeId,
          targetId: b.targetId,
          giverId: b.giverId,
          pattern: d.pattern,
          sourceFoeId: b.investigateCombat?.foeId,
        }),
        { strategy: 'random', seed, maxSteps: -1, maxNodes: 0 },
      )
    },
  }
}
