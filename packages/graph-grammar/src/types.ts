// ============================================================================
// Core data model for the graph grammar system.
//
// A *host graph* is the graph being rewritten. A *grammar* is an ordered set of
// *rules*. Each rule has a left-hand side (LHS, the pattern to match) and a
// right-hand side (RHS, the replacement). A *morphism* maps LHS elements to RHS
// elements; LHS nodes that are also present in the RHS (i.e. mapped) are
// *preserved*, unmapped LHS nodes are *deleted*, and unmapped RHS nodes are
// *created*.
// ============================================================================

export type PropValue = string | number | boolean | null
export type Props = Record<string, PropValue>

/**
 * A node in any graph (host, LHS, or RHS).
 *
 * Carries semantic data , `id`, `label`, user `props` , plus optional layout
 * coordinates (`x`/`y`), the way graph interchange formats (GraphML, GEXF) do.
 * Physics state , force-sim pins and velocity , is deliberately NOT here: it is
 * pure renderer runtime, owned by the editor's own positioned-node type. The
 * JSON schemas pass such extra fields through untouched (see schema.ts) so a
 * renderer's transient state doesn't get destroyed on import/export.
 */
export interface GNode {
  id: string
  /** The symbol / type / label of the node. The primary matching key. */
  label: string
  /** Arbitrary user properties used for advanced predicate matching. */
  props: Props
  /** Optional layout position. */
  x?: number
  y?: number
}

/** A (possibly directed) edge. */
export interface GEdge {
  id: string
  source: string
  target: string
  label: string
  props: Props
  directed: boolean
}

export interface Graph {
  nodes: GNode[]
  edges: GEdge[]
}

// ---------------------------------------------------------------------------
// Predicates for advanced property matching.
// ---------------------------------------------------------------------------

export type PredicateOp = 'exists' | 'absent' | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'regex' | 'in'

/**
 * A reference to a grammar global (see GlobalVar), read at match or rewrite
 * time: "the current value of global `global`, plus `add` when it is a number".
 */
export interface GlobalRef {
  global: string
  add?: Offset
}

/**
 * The `+ add` on a global or a prop reference: a fixed number, or the current
 * value of another global (`{ global: name }`). A missing or non-numeric
 * offset global makes the whole reference unresolved.
 */
export type Offset = number | { global: string } | ExprRef

/**
 * An expression in place of a fixed value (see expr.ts), typed in a value box
 * with a leading `=`. Where it sits decides what it can read: offsets and caps
 * read globals; predicate values also read `this` and the other matched nodes.
 */
export interface ExprRef {
  expr: string
}

export interface PropPredicate {
  key: string
  op: PredicateOp
  /** A fixed value, a list (for `in`), or a grammar global to compare against. */
  value?: PropValue | PropValue[] | GlobalRef | ExprRef
}

/**
 * A node in an LHS pattern. In addition to a label it can carry predicates and
 * a wildcard flag. `label === "*"` (or wildcard true) matches any label.
 */
export interface PatternNode extends GNode {
  wildcard?: boolean
  predicates?: PropPredicate[]
  /**
   * If true, this pattern node must NOT be adjacent to anything outside the
   * match beyond what the pattern specifies. Used for context-sensitive rules.
   */
  exactDegree?: number | null
  /** The name rule text uses for this node (`nPath1.npathPos`). Defaults to the label when unique. */
  ref?: string
  /** The editor gave the name (label + number); it follows label changes. */
  refAuto?: boolean
}

/**
 * A path link: the two end nodes are joined by a chain of any number of host
 * nodes. Check only; the nodes in between are not matched or changed. Holds
 * when the fewest steps from one end to the other (through `via`-labelled nodes
 * when set, following direction when the link is directed) is within min..max.
 */
export interface PathSpec {
  /** Fewest steps allowed (default 1). */
  min?: Offset
  /** Most steps allowed (default: no limit). */
  max?: Offset
  /** Only pass through nodes with this label. */
  via?: string
}

export interface PatternEdge extends GEdge {
  wildcard?: boolean
  predicates?: PropPredicate[]
  /** If true, direction is ignored when matching this edge. */
  anyDirection?: boolean
  /** Set when this is a path link rather than a single edge. */
  path?: PathSpec
}

/**
 * Cross-node relation ops. `within` / `beyond` compare the absolute
 * difference |A − B| to `value`; the others compare A to (B + `value`).
 * `eq` / `neq` with no `value` also work on non-numeric props (strict equality).
 */
export type RelationOp = 'within' | 'beyond' | 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte'

/**
 * A check between two matched pattern nodes, evaluated once every node in the
 * pattern is bound: "prop `aKey` of node `a` <op> prop `bKey` of node `b`
 * (+ `value`)". A relation that names a node not in the pattern is ignored.
 */
export interface PatternRelation {
  a: string
  aKey: string
  op: RelationOp
  b: string
  bKey: string
  /** The offset or tolerance: a number or a global. Blank with eq / neq compares any props. */
  value?: Offset
}

export interface PatternGraph {
  nodes: PatternNode[]
  edges: PatternEdge[]
  /** Optional cross-node property relations (see PatternRelation). */
  relations?: PatternRelation[]
  /**
   * Expressions that must all hold once every node is bound, e.g.
   * `prev.corridorStep < tip.corridorLeft` (see expr.ts).
   */
  conditions?: string[]
  /** The checks box: one expression per line, all must hold (see script.ts). */
  checks?: string
}

// ---------------------------------------------------------------------------
// RHS , the replacement graph. RHS nodes/edges may reference an LHS element id
// via `mapFrom` meaning "this is the same element, preserved/relabelled".
// ---------------------------------------------------------------------------

export interface RhsNode extends GNode {
  /** id of the LHS node this preserves, if any. */
  mapFrom?: string | null
  /**
   * Optional property mutations applied when this node is created/preserved.
   * Supports literal values and a few expressions (see rewrite.ts).
   */
  setProps?: Record<string, PropExpr>
  /** The name rule text uses for a node this rule creates (`branch1`). */
  ref?: string
  /** The editor gave the name (label + number); it follows label changes. */
  refAuto?: boolean
}

export interface RhsEdge extends GEdge {
  mapFrom?: string | null
  /**
   * Optional property mutations applied when this edge is created or preserved.
   * Mirrors RhsNode.setProps: literals plus the same expressions (copy from a
   * bound LHS node, counter, randInt …), evaluated at rewrite time. On a
   * preserved (`mapFrom`) edge the values are merged onto the existing props.
   */
  setProps?: Record<string, PropExpr>
}

export interface RhsGraph {
  nodes: RhsNode[]
  edges: RhsEdge[]
}

/** A property expression evaluated at rewrite time. */
/**
 * A numeric prop of a bound LHS node, plus an optional constant:
 * `props[key] of node from + add`. Used as a randInt / randFloat bound.
 */
export interface PropRef {
  from: string
  key: string
  add?: Offset
}

/** One side of a gap bound: prop `key` of the bound LHS node `from`. */
export interface PropSide {
  from: string
  key: string
}

/**
 * The gap between two props of bound LHS nodes, padded, scaled and shifted:
 * `(|a.key − b.key| + add) × mul + plus`. `add` and `plus` default to 0, `mul`
 * to 1; each is a number or a global. Used as a randInt / randFloat bound.
 */
export interface GapRef {
  gap: { a: PropSide; b: PropSide }
  /** Added to the gap before scaling. */
  add?: Offset
  /** Scales the padded gap. */
  mul?: Offset
  /** Added after scaling. */
  plus?: Offset
}

/** A random-range bound: a fixed number, a prop of a matched LHS node, a
 *  grammar global (each + an optional constant), or the gap between two props. */
export type PropBound = number | PropRef | GlobalRef | GapRef

export type PropExpr =
  | { kind: 'literal'; value: PropValue }
  | { kind: 'copy'; from: string; key: string } // copy from a bound LHS node id
  | { kind: 'randInt'; min: PropBound; max: PropBound }
  | { kind: 'randFloat'; min: PropBound; max: PropBound }
  | { kind: 'increment'; from: string; key: string; by: number }
  | { kind: 'counter' } // global monotonically increasing counter
  | { kind: 'global'; name: string; add?: Offset } // a grammar global (+ add when numeric)
  | { kind: 'expr'; src: string } // an expression over the matched nodes and globals (expr.ts)

// ---------------------------------------------------------------------------
// Edge embedding / gluing instructions. When an LHS node is deleted but had
// edges to the surrounding host graph ("dangling" edges), the embedding rules
// say how to reconnect them.
// ---------------------------------------------------------------------------

export type EmbeddingStrategy =
  | 'remove' // drop dangling edges (default for deleted nodes)
  | 'redirectToAll' // reconnect every dangling edge to all RHS-new nodes
  | 'redirectTo' // reconnect dangling edges to a specific RHS node

export interface EmbeddingRule {
  /** LHS node id whose dangling edges this rule governs. */
  lhsNodeId: string
  strategy: EmbeddingStrategy
  /** RHS node id to redirect to (for redirectTo). */
  targetRhsNodeId?: string | null
  /** Only reconnect dangling edges whose label matches (optional). */
  edgeLabelFilter?: string | null
  /**
   * Only reconnect dangling edges of this orientation relative to the deleted
   * node: 'outgoing' = the deleted node was the edge's source, 'incoming' = it
   * was the target. Lets several rules route a node's edges by direction.
   */
  directionFilter?: 'incoming' | 'outgoing' | null
  /** Keep the original edge label, or relabel reconnected edges. */
  newEdgeLabel?: string | null
}

// ---------------------------------------------------------------------------
// A rule.
// ---------------------------------------------------------------------------

export interface Rule {
  id: string
  name: string
  enabled: boolean
  /** Relative selection weight for stochastic application. */
  weight: number
  /** Probability [0..1] that a found match is actually applied. */
  probability: number
  /** Priority , higher priority rules are tried first in priority mode. */
  priority: number
  /**
   * Maximum times this rule may fire in a single run (0 = unlimited): a number,
   * or a global whose current value is the cap. A missing or non-numeric global
   * stops the rule from firing.
   */
  maxApplications: Offset
  lhs: PatternGraph
  rhs: RhsGraph
  /** node id -> node id morphism is implicit via RhsNode.mapFrom, but we keep
   *  an explicit list too for the UI's connector lines. */
  morphism: Morphism[]
  embedding: EmbeddingRule[]
  /** Negative application conditions: extra subgraphs that must NOT exist. */
  nac?: PatternGraph[]
  /**
   * Writes to grammar globals when the rule fires, by global name. Every
   * expression reads the values from before the rule fired; the writes land
   * after the rewrite. A write to a global that is missing or not `writable`
   * is skipped.
   */
  setGlobals?: Record<string, PropExpr>
  /** The changes box: `before:` and `on:` lines (see script.ts). Runs after setProps and setGlobals. */
  script?: string
  /** The last number the editor gave each node-name base (so numbers are never reused). */
  refSeq?: Record<string, number>
  /** Editor only: where each canvas panel was dragged to (`lhs`, `rhs`, `nac:0`...). */
  panelPos?: Record<string, { x: number; y: number }>
  description?: string
  color?: string
  /** Optional display grouping for the rule list (e.g. a reaction phase).
   *  Purely organisational , it does not affect matching or application order. */
  group?: string
  /**
   * Rules that share a number are linked: the options of one decision, such as a
   * Grow rule and a Dies rule that both start from the same match. Editor only;
   * the engine ignores it.
   */
  link?: number
}

export interface Morphism {
  lhsNodeId: string
  rhsNodeId: string
}

// ---------------------------------------------------------------------------
// Grammar , the whole rule set plus run configuration.
// ---------------------------------------------------------------------------

export type ApplicationStrategy =
  | 'random' // pick a random enabled rule weighted, apply one random match
  | 'priority' // try rules in priority order, first applicable wins
  | 'sequential' // go through rules in list order each step
  | 'maximal' // apply all non-overlapping matches of one rule at once

export interface GrammarConfig {
  strategy: ApplicationStrategy
  /** RNG seed for reproducible stochastic runs. */
  seed: number
  /** Stop after this many rewrite steps (safety bound). */
  maxSteps: number
  /** Stop when host graph reaches this many nodes (0 = no bound). */
  maxNodes: number
  /**
   * Priority strategy only: once a rule at some priority fires, rules above that
   * priority are never tried again (a `priority = N` line in a rule's changes box
   * moves the line up or down). Off or missing: every step starts from the top.
   */
  descendOnly?: boolean
}

/**
 * A grammar-wide named value that any rule can read without a node for it in
 * its pattern. Each run starts from `value`. Only a `writable` global can be
 * changed by a rule's `setGlobals`; the others are protected settings.
 */
export interface GlobalVar {
  name: string
  value: PropValue
  writable: boolean
}

export interface Grammar {
  id: string
  name: string
  rules: Rule[]
  config: GrammarConfig
  /** Starting graph (axiom). */
  start: Graph
  /** Grammar globals (see GlobalVar). Absent in grammars that use none. */
  globals?: GlobalVar[]
  /**
   * Rule-list folders, as paths (`Branches/Grow` is the folder Grow inside
   * Branches), in the order the list shows them. Holds folders that have no rule
   * yet; a rule's `group` is the path of the folder it sits in. Editor only.
   */
  folders?: string[]
}

// ---------------------------------------------------------------------------
// Match result.
// ---------------------------------------------------------------------------

export interface Match {
  ruleId: string
  /** LHS node id -> host node id. */
  nodeMap: Record<string, string>
  /** LHS edge id -> host edge id. */
  edgeMap: Record<string, string>
}

export interface RewriteResult {
  applied: boolean
  ruleId?: string
  match?: Match
  /** ids of nodes created in this step (for animation/highlight). */
  createdNodes: string[]
  createdEdges: string[]
  deletedNodes: string[]
  deletedEdges: string[]
}
