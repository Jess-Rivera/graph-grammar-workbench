// ============================================================================
// Runtime schemas for the core data model (see ./types.ts).
//
// `types.ts` stays the documented, hand-written home of the public types. This
// module mirrors the *serializable* subset of that model as zod schemas so we
// can validate untrusted input (imported grammars, pasted JSON graphs) at the
// boundary instead of casting blindly.
//
// The two are kept in lockstep by the compile-time `assertSync` checks at the
// bottom: if a schema drifts from its interface in either direction, the build
// (`tsc --noEmit`) fails.
// ============================================================================

import { z } from 'zod'
import type {
  PropValue,
  Props,
  GNode,
  GEdge,
  Graph,
  PredicateOp,
  PropPredicate,
  GlobalRef,
  GlobalVar,
  PatternNode,
  PatternEdge,
  RelationOp,
  PatternRelation,
  PatternGraph,
  RhsNode,
  RhsEdge,
  RhsGraph,
  PropExpr,
  PropRef,
  PropBound,
  PropSide,
  GapRef,
  EmbeddingStrategy,
  EmbeddingRule,
  Rule,
  Morphism,
  ApplicationStrategy,
  GrammarConfig,
  Grammar,
} from './types.ts'

// --- primitives -------------------------------------------------------------

export const PropValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()])
export const PropsSchema = z.record(z.string(), PropValueSchema)

// --- graph elements ---------------------------------------------------------

// A node is id/label/props plus optional layout coordinates (x/y). The node
// schemas below also add `.catchall(z.unknown())` so that a renderer's transient
// physics state , force-sim pins (fx/fy) and velocity (vx/vy) , passes through
// import/export untouched, without the engine modelling it.
const NodeShape = {
  id: z.string(),
  label: z.string(),
  props: PropsSchema,
  x: z.number().optional(),
  y: z.number().optional(),
}

export const GNodeSchema = z.object(NodeShape).catchall(z.unknown())

export const GEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: z.string(),
  props: PropsSchema,
  directed: z.boolean(),
})

export const GraphSchema = z.object({
  nodes: z.array(GNodeSchema),
  edges: z.array(GEdgeSchema),
})

// --- predicates -------------------------------------------------------------

export const PredicateOpSchema = z.enum([
  'exists',
  'absent',
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'regex',
  'in',
])

export const ExprRefSchema = z.object({ expr: z.string() })
export const OffsetSchema = z.union([z.number(), z.object({ global: z.string() }), ExprRefSchema])
export const GlobalRefSchema = z.object({ global: z.string(), add: OffsetSchema.optional() })

export const PropPredicateSchema = z.object({
  key: z.string(),
  op: PredicateOpSchema,
  value: z.union([PropValueSchema, z.array(PropValueSchema), GlobalRefSchema, ExprRefSchema]).optional(),
})

// --- LHS pattern ------------------------------------------------------------

export const PatternNodeSchema = z
  .object({
    ...NodeShape,
    wildcard: z.boolean().optional(),
    predicates: z.array(PropPredicateSchema).optional(),
    exactDegree: z.number().nullable().optional(),
    ref: z.string().optional(),
    refAuto: z.boolean().optional(),
  })
  .catchall(z.unknown())

export const PatternEdgeSchema = GEdgeSchema.extend({
  wildcard: z.boolean().optional(),
  predicates: z.array(PropPredicateSchema).optional(),
  anyDirection: z.boolean().optional(),
  path: z.object({ min: OffsetSchema.optional(), max: OffsetSchema.optional(), via: z.string().optional() }).optional(),
})

export const RelationOpSchema = z.enum(['within', 'beyond', 'eq', 'neq', 'lt', 'lte', 'gt', 'gte'])

export const PatternRelationSchema = z.object({
  a: z.string(),
  aKey: z.string(),
  op: RelationOpSchema,
  b: z.string(),
  bKey: z.string(),
  value: OffsetSchema.optional(),
})

export const PatternGraphSchema = z.object({
  nodes: z.array(PatternNodeSchema),
  edges: z.array(PatternEdgeSchema),
  relations: z.array(PatternRelationSchema).optional(),
  conditions: z.array(z.string()).optional(),
  checks: z.string().optional(),
})

// --- RHS replacement --------------------------------------------------------

export const PropRefSchema = z.object({ from: z.string(), key: z.string(), add: OffsetSchema.optional() })
export const PropSideSchema = z.object({ from: z.string(), key: z.string() })
export const GapRefSchema = z.object({
  gap: z.object({ a: PropSideSchema, b: PropSideSchema }),
  add: OffsetSchema.optional(),
  mul: OffsetSchema.optional(),
  plus: OffsetSchema.optional(),
})
export const PropBoundSchema = z.union([z.number(), GapRefSchema, PropRefSchema, GlobalRefSchema])

export const PropExprSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('literal'), value: PropValueSchema }),
  z.object({ kind: z.literal('copy'), from: z.string(), key: z.string() }),
  z.object({ kind: z.literal('randInt'), min: PropBoundSchema, max: PropBoundSchema }),
  z.object({ kind: z.literal('randFloat'), min: PropBoundSchema, max: PropBoundSchema }),
  z.object({ kind: z.literal('increment'), from: z.string(), key: z.string(), by: z.number() }),
  z.object({ kind: z.literal('counter') }),
  z.object({ kind: z.literal('global'), name: z.string(), add: OffsetSchema.optional() }),
  z.object({ kind: z.literal('expr'), src: z.string() }),
])

export const RhsNodeSchema = z
  .object({
    ...NodeShape,
    mapFrom: z.string().nullable().optional(),
    setProps: z.record(z.string(), PropExprSchema).optional(),
    ref: z.string().optional(),
    refAuto: z.boolean().optional(),
  })
  .catchall(z.unknown())

export const RhsEdgeSchema = GEdgeSchema.extend({
  mapFrom: z.string().nullable().optional(),
  setProps: z.record(z.string(), PropExprSchema).optional(),
})

export const RhsGraphSchema = z.object({
  nodes: z.array(RhsNodeSchema),
  edges: z.array(RhsEdgeSchema),
})

// --- embedding --------------------------------------------------------------

export const EmbeddingStrategySchema = z.enum(['remove', 'redirectToAll', 'redirectTo'])

export const EmbeddingRuleSchema = z.object({
  lhsNodeId: z.string(),
  strategy: EmbeddingStrategySchema,
  targetRhsNodeId: z.string().nullable().optional(),
  edgeLabelFilter: z.string().nullable().optional(),
  directionFilter: z.enum(['incoming', 'outgoing']).nullable().optional(),
  newEdgeLabel: z.string().nullable().optional(),
})

// --- rule -------------------------------------------------------------------

export const MorphismSchema = z.object({
  lhsNodeId: z.string(),
  rhsNodeId: z.string(),
})

export const RuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  weight: z.number(),
  probability: z.number(),
  priority: z.number(),
  maxApplications: OffsetSchema,
  lhs: PatternGraphSchema,
  rhs: RhsGraphSchema,
  morphism: z.array(MorphismSchema),
  embedding: z.array(EmbeddingRuleSchema),
  nac: z.array(PatternGraphSchema).optional(),
  setGlobals: z.record(z.string(), PropExprSchema).optional(),
  script: z.string().optional(),
  refSeq: z.record(z.string(), z.number()).optional(),
  panelPos: z.record(z.string(), z.object({ x: z.number(), y: z.number() })).optional(),
  description: z.string().optional(),
  color: z.string().optional(),
  group: z.string().optional(),
  link: z.number().int().positive().optional(),
})

// --- grammar ----------------------------------------------------------------

export const ApplicationStrategySchema = z.enum(['random', 'priority', 'sequential', 'maximal'])

export const GrammarConfigSchema = z.object({
  strategy: ApplicationStrategySchema,
  seed: z.number(),
  maxSteps: z.number(),
  maxNodes: z.number(),
  descendOnly: z.boolean().optional(),
})

export const GlobalVarSchema = z.object({ name: z.string(), value: PropValueSchema, writable: z.boolean() })

export const GrammarSchema = z.object({
  id: z.string(),
  name: z.string(),
  rules: z.array(RuleSchema),
  config: GrammarConfigSchema,
  start: GraphSchema,
  globals: z.array(GlobalVarSchema).optional(),
  folders: z.array(z.string()).optional(),
})

// ----------------------------------------------------------------------------
// Compile-time sync: each schema's inferred type must be mutually assignable
// with its hand-written interface. Purely type-level , no runtime cost.
// ----------------------------------------------------------------------------

type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
// eslint-disable-next-line @typescript-eslint/no-unused-vars
type AssertSync<_T extends true> = never

// eslint-disable-next-line @typescript-eslint/no-unused-vars
type _checks = [
  AssertSync<Exact<z.infer<typeof PropValueSchema>, PropValue>>,
  AssertSync<Exact<z.infer<typeof PropsSchema>, Props>>,
  AssertSync<Exact<z.infer<typeof GNodeSchema>, GNode>>,
  AssertSync<Exact<z.infer<typeof GEdgeSchema>, GEdge>>,
  AssertSync<Exact<z.infer<typeof GraphSchema>, Graph>>,
  AssertSync<Exact<z.infer<typeof PredicateOpSchema>, PredicateOp>>,
  AssertSync<Exact<z.infer<typeof GlobalRefSchema>, GlobalRef>>,
  AssertSync<Exact<z.infer<typeof PropPredicateSchema>, PropPredicate>>,
  AssertSync<Exact<z.infer<typeof GlobalVarSchema>, GlobalVar>>,
  AssertSync<Exact<z.infer<typeof PatternNodeSchema>, PatternNode>>,
  AssertSync<Exact<z.infer<typeof PatternEdgeSchema>, PatternEdge>>,
  AssertSync<Exact<z.infer<typeof RelationOpSchema>, RelationOp>>,
  AssertSync<Exact<z.infer<typeof PatternRelationSchema>, PatternRelation>>,
  AssertSync<Exact<z.infer<typeof PatternGraphSchema>, PatternGraph>>,
  AssertSync<Exact<z.infer<typeof PropRefSchema>, PropRef>>,
  AssertSync<Exact<z.infer<typeof PropSideSchema>, PropSide>>,
  AssertSync<Exact<z.infer<typeof GapRefSchema>, GapRef>>,
  AssertSync<Exact<z.infer<typeof PropBoundSchema>, PropBound>>,
  AssertSync<Exact<z.infer<typeof PropExprSchema>, PropExpr>>,
  AssertSync<Exact<z.infer<typeof RhsNodeSchema>, RhsNode>>,
  AssertSync<Exact<z.infer<typeof RhsEdgeSchema>, RhsEdge>>,
  AssertSync<Exact<z.infer<typeof RhsGraphSchema>, RhsGraph>>,
  AssertSync<Exact<z.infer<typeof EmbeddingStrategySchema>, EmbeddingStrategy>>,
  AssertSync<Exact<z.infer<typeof EmbeddingRuleSchema>, EmbeddingRule>>,
  AssertSync<Exact<z.infer<typeof MorphismSchema>, Morphism>>,
  AssertSync<Exact<z.infer<typeof RuleSchema>, Rule>>,
  AssertSync<Exact<z.infer<typeof ApplicationStrategySchema>, ApplicationStrategy>>,
  AssertSync<Exact<z.infer<typeof GrammarConfigSchema>, GrammarConfig>>,
  AssertSync<Exact<z.infer<typeof GrammarSchema>, Grammar>>,
]
