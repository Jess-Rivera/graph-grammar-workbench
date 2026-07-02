import { z } from 'zod'

// ============================================================================
// The single source of truth for the wiki-augmented quest format. The zod
// schema below both (a) types the fixtures via z.infer and (b) is emitted to
// schema/augmented-quest.schema.json (see scripts/gen-schema.ts) for editor
// `$schema` validation. Objects are STRICT, so a stray `rel` (instead of the
// correct edge `label`) or any unexpected key is flagged immediately.
//
// Two semantic invariants are layered on top via a refinement (runtime only —
// JSON Schema cannot express them, so they're enforced by the build gate and
// the test suite rather than the editor):
//   1. A quest has exactly ONE `Start` node — the dedicated entry terminal that
//      marks where the quest begins (wired to the first step by a `begins` edge),
//      instead of implicitly assuming the first given step is the start.
//   2. Every `Step` node is self-describing: it carries `objective`,
//      `completion`, and `interaction` props so the step alone says WHAT is
//      expected and WHAT causes it to advance — the `then` edge only records the
//      ordering, never the qualifying condition.
// ============================================================================

const PropValue = z.union([z.string(), z.number(), z.boolean(), z.null()])
const Props = z.record(z.string(), PropValue)

/** Interaction categories a Step can represent — answers "what kind of beat is this?". */
export const STEP_INTERACTIONS = [
  'travel', // going through / reaching a location
  'dialogue', // talking to a person
  'combat', // defeating a foe
  'acquisition', // picking up / receiving an item
  'skillcheck', // passing a skill/stat gate
  'system', // operating a device / world mechanism (switches, terminals, doors)
  'stealth', // sneaking / avoiding detection
  'decision', // making a branching choice
  'report', // reporting back / handing in
  'escort', // moving or protecting an NPC
  'wait', // a timed / conditional delay
] as const

export const AugmentedNodeSchema = z.strictObject({
  id: z.string(),
  /**
   * Rich node type. Recognised: Start (the dedicated entry terminal) /
   * Giver/Step/Location/NPC/Foe/Item/Reward/SkillCheck/Choice/Prerequisite/
   * Consequence/Faction/End/Fail (unknown → Entity kind).
   */
  type: z.string(),
  /** For Step nodes: the action verb (talk/travel/kill/activate/…) → becomes the node label. */
  action: z.string().optional(),
  name: z.string().optional(),
  text: z.string().optional(),
  /**
   * Free-form key/value annotations. Conventional Step props (required on every
   * `Step` — see the refinement below):
   *   • `objective`    — what the player must accomplish in this step.
   *   • `completion`   — the explicit condition that, once met, advances the quest
   *                      to the next step (the qualifying trigger behind the `then`).
   *   • `interaction`  — one of STEP_INTERACTIONS (travel/dialogue/combat/…).
   * Optional: `optional`, `branch`, `stage`, `detail`, skill/threshold/onPass/…
   */
  props: Props.optional(),
})

export const AugmentedEdgeSchema = z.strictObject({
  source: z.string(),
  target: z.string(),
  /** The relationship type AND the edge's label (then/begins/at/targets/choice/…). NOT `rel`. */
  label: z.string(),
  /**
   * Free-form per-edge annotations. Conventional keys:
   *   • `order`     — integer firing/precedence order among sibling edges leaving
   *                   the same node (1-based); records the sequence in which
   *                   parallel branches or objectives are expected to fire.
   *   • `condition` — the guard under which this branch/choice is taken.
   */
  props: Props.optional(),
})

const AugmentedQuestObjectSchema = z.strictObject({
  $schema: z.string().optional(),
  title: z.string(),
  game: z.string(),
  url: z.string(),
  meta: Props.optional(),
  nodes: z.array(AugmentedNodeSchema),
  edges: z.array(AugmentedEdgeSchema),
})

/** The plain structural object schema — emitted to JSON Schema (refinements can't be). */
export { AugmentedQuestObjectSchema }

const REQUIRED_STEP_PROPS = ['objective', 'completion', 'interaction'] as const

/** The full validation schema: structure + the two semantic invariants. */
export const AugmentedQuestSchema = AugmentedQuestObjectSchema.superRefine((q, ctx) => {
  // Invariant 1: exactly one dedicated Start node.
  const starts = q.nodes.filter((n) => n.type === 'Start')
  if (starts.length !== 1) {
    ctx.addIssue({
      code: 'custom',
      message: `a quest needs exactly one Start node (the dedicated entry terminal); found ${starts.length}`,
      path: ['nodes'],
    })
  }
  // Invariant 2: every Step is self-describing.
  q.nodes.forEach((n, i) => {
    if (n.type !== 'Step') return
    const p = n.props ?? {}
    for (const key of REQUIRED_STEP_PROPS) {
      const val = p[key]
      if (typeof val !== 'string' || !val.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: `Step '${n.id}' is missing non-empty props.${key} (every step must say what is expected and what causes it to transition)`,
          path: ['nodes', i, 'props', key],
        })
      }
    }
  })
})

export type AugmentedNode = z.infer<typeof AugmentedNodeSchema>
export type AugmentedEdge = z.infer<typeof AugmentedEdgeSchema>
export type AugmentedQuest = z.infer<typeof AugmentedQuestSchema>

/** Validate a parsed quest object; returns a flat list of `path: message` errors (empty = valid). */
export function validateAugmentedQuest(raw: unknown): string[] {
  const r = AugmentedQuestSchema.safeParse(raw)
  if (r.success) return []
  return r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
}
