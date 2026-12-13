import { useState } from 'react'
import { X, Plus, ArrowRight, ArrowLeftRight, Minus, Pencil } from 'lucide-react'
import type {
  Rule,
  PatternNode,
  PatternEdge,
  RhsNode,
  RhsEdge,
  PropExpr,
  PredicateOp,
  PatternRelation,
  RelationOp,
  EmbeddingRule,
  EmbeddingStrategy,
} from 'graph-grammar'
import { isExprRef, isGlobalRef, isValidRef, patternRefs, refOf } from 'graph-grammar'
import type { PatternGraph } from 'graph-grammar'

/** Anything carrying a `setProps` map , an RHS node or an RHS edge. The
 *  property editor below works against this shape, so it serves both. */
type PropTarget = { setProps?: Record<string, PropExpr> }
import { useApp } from '../../AppContext.tsx'
import { ComboBox } from '../ComboBox.tsx'
import { NodePicker } from './NodePicker.tsx'
import { ValueOrGlobalInput, fromOffset, toOffset } from './ValueOrGlobalInput.tsx'
import { ExprFields } from './ExprEditor.tsx'
import { FloatingPanel } from './FloatingPanel.tsx'
import { exprText } from './exprText.ts'
import { findLeftovers, removeLeftovers } from '../../leftovers.ts'
import { renameRefInExprs } from '../../ruleExprs.ts'
import { ExprReachContext, type ExprReach } from './exprCheck.ts'
import { ExprTextInput } from './ExprTextInput.tsx'
import {
  hostLabels,
  isPattern,
  isNac,
  nacIndex,
  panelLabel,
  nodesOf,
  edgesOf,
  type PanelId,
  type Sel,
} from './model.ts'

interface Props {
  rule: Rule
  sel: Sel
  commit: () => void
  onDelete: () => void
}

const OPS: PredicateOp[] = ['exists', 'absent', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'regex', 'in']
const RELATION_OPS: RelationOp[] = ['within', 'beyond', 'eq', 'neq', 'lt', 'lte', 'gt', 'gte']

/** The pattern a panel's expressions read: its own for a NAC, else the LHS. */
function patternFor(rule: Rule, panel: PanelId): PatternGraph {
  return isNac(panel) ? rule.nac![nacIndex(panel)] : rule.lhs
}

/** Which node names an expression typed for this selection may use. */
function reachFor(rule: Rule, sel: Sel): ExprReach {
  if (!sel || sel.kind === 'map') return { refs: [...patternRefs(rule.lhs).keys()], allowThis: false }
  const refs = [...patternRefs(patternFor(rule, sel.panel)).keys()]
  if (sel.kind === 'edge') return { refs, allowThis: isPattern(sel.panel) }
  if (isPattern(sel.panel)) return { refs, allowThis: true }
  const rn = rule.rhs.nodes.find((n) => n.id === sel.id)
  return { refs, allowThis: !!rn?.mapFrom }
}

/** Path bounds and other plain offsets read globals only. */
const GLOBALS_ONLY: ExprReach = { refs: [], allowThis: false }

export function Inspector(props: Props) {
  return (
    <ExprReachContext.Provider value={reachFor(props.rule, props.sel)}>
      <InspectorBody {...props} />
    </ExprReachContext.Provider>
  )
}

function InspectorBody({ rule, sel, commit, onDelete }: Props) {
  if (!sel)
    return (
      <div className="insp">
        <div className="insp-empty">Select a node, edge, or mapping line to edit its details.</div>
        <h5>Conditions (all must hold)</h5>
        <ConditionsEditor pattern={rule.lhs} commit={commit} />
        <h5>Set globals (on apply)</h5>
        <SetGlobalsEditor rule={rule} commit={commit} />
        <LeftoversEditor rule={rule} commit={commit} />
      </div>
    )
  if (sel.kind === 'node')
    return <NodeInspector key={sel.id} rule={rule} panel={sel.panel} id={sel.id} commit={commit} onDelete={onDelete} />
  if (sel.kind === 'edge')
    return <EdgeInspector key={sel.id} rule={rule} panel={sel.panel} id={sel.id} commit={commit} onDelete={onDelete} />
  return <MapInspector key={sel.rhsNodeId} rule={rule} rhsNodeId={sel.rhsNodeId} onDelete={onDelete} />
}

/**
 * Expressions the whole match must pass, checked once every node is bound
 * (e.g. `prev.corridorStep < tip.corridorLeft`). Nodes are named as in the
 * node inspector's "Name in expressions".
 */
function ConditionsEditor({ pattern, commit }: { pattern: PatternGraph; commit: () => void }) {
  const list = pattern.conditions ?? []
  const names = [...patternRefs(pattern).keys()]
  return (
    <div className="pred-list">
      <div className="insp-note">
        Checked on the whole match. Nodes by name ({names.length ? names.join(', ') : 'none named yet'}), globals by
        name; e.g. <code>a.pos &lt; b.pos - 1</code>, <code>dist(a, b) &gt;= 3</code>.
      </div>
      {list.map((c, i) => (
        <div className="pred-row" key={i}>
          <ExprTextInput
            value={c}
            placeholder="e.g. a.x < b.x"
            onChange={(v) => {
              list[i] = v
              commit()
            }}
          />
          <button
            className="icon-btn"
            title="Remove"
            onClick={() => {
              list.splice(i, 1)
              if (list.length === 0) delete pattern.conditions
              commit()
            }}
          >
            <X size={13} />
          </button>
        </div>
      ))}
      <button
        className="small"
        onClick={() => {
          pattern.conditions = [...list, '']
          commit()
        }}
      >
        <Plus size={13} /> condition
      </button>
    </div>
  )
}

/**
 * The name expressions use for a pattern node. Blank falls back to the label
 * when the label is one plain word that no other node in the pattern uses.
 * Renaming rewrites the expressions that used the old name.
 */
function RefField({
  rule,
  pattern,
  node,
  commit,
}: {
  rule: Rule
  pattern: PatternGraph
  node: PatternNode
  commit: () => void
}) {
  const current = refOf(pattern, node.id)
  const [draft, setDraft] = useState(node.ref ?? '')
  const bad = draft !== '' && !isValidRef(draft)
  const taken = draft !== '' && pattern.nodes.some((n) => n !== node && refOf(pattern, n.id) === draft)
  return (
    <Field label="Name in expressions">
      <input
        className={bad || taken ? 'expr-bad' : undefined}
        value={draft}
        placeholder={current ? `${current} (from the label)` : 'none: label repeats or has spaces'}
        title={
          bad
            ? 'One word: letters, digits and _, not starting with a digit'
            : taken
              ? 'Another node already uses this name'
              : undefined
        }
        onChange={(e) => {
          const next = e.target.value.trim()
          setDraft(next)
          if (
            (next !== '' && !isValidRef(next)) ||
            pattern.nodes.some((n) => n !== node && refOf(pattern, n.id) === next && next !== '')
          )
            return
          const before = refOf(pattern, node.id)
          if (next === '') delete node.ref
          else node.ref = next
          const after = refOf(pattern, node.id)
          if (before && after && before !== after) renameRefInExprs(rule, pattern, before, after)
          commit()
        }}
      />
    </Field>
  )
}

/**
 * The rule's writes to grammar globals. Each write is an expression (the same
 * kinds as Set properties); all of them read the values from before the rule
 * fired. Only writable globals are offered.
 */
function SetGlobalsEditor({ rule, commit }: { rule: Rule; commit: () => void }) {
  const app = useApp()
  const writable = app.globals.filter((g) => g.writable).map((g) => g.name)
  const unused = writable.filter((n) => !(n in (rule.setGlobals ?? {})))
  const holder: PropTarget = {
    get setProps() {
      return rule.setGlobals
    },
    set setProps(v) {
      rule.setGlobals = v && Object.keys(v).length ? v : undefined
    },
  }
  return (
    <div className="pred-list">
      {Object.entries(rule.setGlobals ?? {}).map(([name, expr]) => (
        <ExprRow
          key={name}
          rule={rule}
          target={holder}
          propKey={name}
          expr={expr}
          commit={() => {
            if (rule.setGlobals && Object.keys(rule.setGlobals).length === 0) rule.setGlobals = undefined
            commit()
          }}
        />
      ))}
      {writable.length === 0 ? (
        <div className="insp-note">No writable globals. Tick “writable” on a global in the Globals panel first.</div>
      ) : (
        unused.length > 0 && (
          <div className="pred-row">
            <select
              className="pred-val"
              value=""
              onChange={(e) => {
                const name = e.target.value
                if (!name) return
                rule.setGlobals = { ...(rule.setGlobals ?? {}), [name]: { kind: 'global', name } }
                commit()
              }}
            >
              <option value="">+ set a global…</option>
              {unused.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        )
      )}
    </div>
  )
}

/**
 * Parts of the rule the engine never reads (see leftovers.ts), each with a
 * remove button. Hidden when there are none.
 */
function LeftoversEditor({ rule, commit }: { rule: Rule; commit: () => void }) {
  const found = findLeftovers(rule)
  if (found.length === 0) return null
  return (
    <>
      <h5>Leftovers (ignored by the engine)</h5>
      <div className="insp-note">
        Usually copied over with a duplicated rule. Removing them changes nothing in a run.
      </div>
      <div className="pred-list">
        {found.map((l) => (
          <div className="pred-row" key={l.key}>
            <span className="leftover-text">{l.text}</span>
            <button
              className="icon-btn"
              title="Remove"
              onClick={() => {
                l.remove(rule)
                commit()
              }}
            >
              <X size={13} />
            </button>
          </div>
        ))}
        {found.length > 1 && (
          <button
            className="small"
            onClick={() => {
              removeLeftovers(rule)
              commit()
            }}
          >
            Remove all {found.length}
          </button>
        )}
      </div>
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  )
}

function NodeInspector({
  rule,
  panel,
  id,
  commit,
  onDelete,
}: {
  rule: Rule
  panel: PanelId
  id: string
  commit: () => void
  onDelete: () => void
}) {
  const app = useApp()
  const node = nodesOf(rule, panel).find((n) => n.id === id)
  if (!node) return null
  // Offer labels drawn from the example graph (and "*" for a pattern wildcard) so
  // the node matches/creates real labels; "Custom label…" still allows new ones.
  const labelOptions = isPattern(panel) ? ['*', ...hostLabels(app, rule)] : hostLabels(app, rule)
  return (
    <div className="insp">
      <h4>{panelLabel(panel)} node</h4>
      <Field label="Label (pick from the graph, or * for wildcard)">
        <ComboBox
          value={node.label}
          options={labelOptions}
          createLabel="Custom label…"
          placeholder="New label…"
          onChange={(v) => {
            node.label = v
            commit()
          }}
        />
      </Field>
      {isPattern(panel) ? (
        <>
          <RefField rule={rule} pattern={patternFor(rule, panel)} node={node as PatternNode} commit={commit} />
          <LhsExtras pn={node as PatternNode} commit={commit} />
          {panel === 'lhs' && <RelationEditor rule={rule} nodeId={id} commit={commit} />}
          {/* Embedding (what happens to a deleted node's edges) only applies to
                the LHS , NAC nodes are never deleted/mapped, they only forbid. */}
          {panel === 'lhs' && !rule.rhs.nodes.some((n) => n.mapFrom === id) && (
            <EmbeddingEditor rule={rule} lhsNodeId={id} commit={commit} />
          )}
        </>
      ) : (
        <RhsExtras rule={rule} rn={node as RhsNode} commit={commit} />
      )}
      <button className="danger small" onClick={onDelete}>
        Delete node
      </button>
    </div>
  )
}

function LhsExtras({ pn, commit }: { pn: PatternNode; commit: () => void }) {
  return (
    <>
      <Field label="Wildcard (match any label)">
        <input
          type="checkbox"
          checked={!!pn.wildcard}
          onChange={(e) => {
            pn.wildcard = e.target.checked
            commit()
          }}
        />
      </Field>
      <Field label="Exact degree (context)">
        <input
          type="number"
          value={pn.exactDegree ?? ''}
          placeholder="any"
          onChange={(e) => {
            pn.exactDegree = e.target.value === '' ? null : Number(e.target.value)
            commit()
          }}
        />
      </Field>
      <h5>Property predicates</h5>
      <PredicateEditor pn={pn} commit={commit} />
    </>
  )
}

/**
 * Cross-node relations whose first node is this LHS node: "this.key <op>
 * other.key (+ value)". Stored on the rule's LHS pattern; the matcher checks
 * them once every LHS node is bound.
 */
function RelationEditor({ rule, nodeId, commit }: { rule: Rule; nodeId: string; commit: () => void }) {
  const others = rule.lhs.nodes.filter((n) => n.id !== nodeId)
  const all = rule.lhs.relations ?? []
  const mine = all.filter((r) => r.a === nodeId)
  const update = (rel: PatternRelation, patch: Partial<PatternRelation>) => {
    Object.assign(rel, patch)
    commit()
  }
  return (
    <>
      <h5>Relations to other LHS nodes</h5>
      <div className="insp-note">
        within / beyond: |this − other| ≤ / &gt; value. Others: this vs other + value. The value is a number or a ◆
        global. Blank value with eq / neq compares any props.
      </div>
      <div className="pred-list">
        {mine.map((rel, i) => (
          <div className="pred-row" key={i}>
            <input
              className="pred-key"
              value={rel.aKey}
              placeholder="this key"
              onChange={(e) => update(rel, { aKey: e.target.value })}
            />
            <select value={rel.op} onChange={(e) => update(rel, { op: e.target.value as RelationOp })}>
              {RELATION_OPS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <NodePicker
              className="pred-val"
              title="The other matched LHS node"
              value={rel.b}
              placeholder=", other node ,"
              options={others.map((n) => ({ id: n.id, label: (n.label || '?') + ' · ' + n.id.slice(-4) }))}
              onChange={(id) => update(rel, { b: id })}
            />
            <input
              className="pred-key"
              value={rel.bKey}
              placeholder="other key"
              onChange={(e) => update(rel, { bKey: e.target.value })}
            />
            <ValueOrGlobalInput
              offset={false}
              value={fromOffset(rel.value, '')}
              onChange={(v) => {
                if (isGlobalRef(v) || isExprRef(v)) return update(rel, { value: toOffset(v) })
                const n = typeof v === 'number' ? v : v === '' ? undefined : Number(v)
                update(rel, { value: n === undefined || isNaN(n) ? undefined : n })
              }}
            />
            <button
              className="icon-btn"
              onClick={() => {
                all.splice(all.indexOf(rel), 1)
                if (all.length === 0) delete rule.lhs.relations
                commit()
              }}
            >
              <X size={13} />
            </button>
          </div>
        ))}
        <button
          className="small"
          disabled={others.length === 0}
          onClick={() => {
            rule.lhs.relations = all
            all.push({ a: nodeId, aKey: '', op: 'within', b: others[0]?.id ?? '', bKey: '', value: 0 })
            commit()
          }}
        >
          <Plus size={13} /> relation
        </button>
      </div>
    </>
  )
}

const EMBED_STRATEGIES: { v: EmbeddingStrategy; label: string }[] = [
  { v: 'remove', label: 'Remove (drop the edges)' },
  { v: 'redirectTo', label: 'Redirect to a node →' },
  { v: 'redirectToAll', label: 'Redirect to all new nodes' },
]

/**
 * Shown when a matched LHS node is *deleted* (has no morphism mapping). It edits
 * the rule's embedding rule for that node , i.e. what happens to the deleted
 * node's edges to the rest of the graph. `redirectTo` a surviving node is how
 * you author node-merging / contraction.
 */
function EmbeddingEditor({ rule, lhsNodeId, commit }: { rule: Rule; lhsNodeId: string; commit: () => void }) {
  const er = rule.embedding.find((e) => e.lhsNodeId === lhsNodeId)
  const strategy: EmbeddingStrategy = er?.strategy ?? 'remove'

  // ensure an explicit embedding entry exists for this node, then return it
  const ensure = (): EmbeddingRule => {
    let e = rule.embedding.find((x) => x.lhsNodeId === lhsNodeId)
    if (!e) {
      e = { lhsNodeId, strategy: 'remove', targetRhsNodeId: null, edgeLabelFilter: null, newEdgeLabel: null }
      rule.embedding.push(e)
    }
    return e
  }
  const newRhsNodes = rule.rhs.nodes.filter((n) => !n.mapFrom)

  return (
    <>
      <h5>On delete , its edges</h5>
      <div className="insp-note">
        This LHS node is deleted (no mapping). Choose what happens to its edges to the rest of the graph when the rule
        fires.
      </div>
      <Field label="Strategy">
        <select
          value={strategy}
          onChange={(e) => {
            const v = e.target.value as EmbeddingStrategy
            const entry = ensure()
            entry.strategy = v
            if (v === 'redirectTo' && !entry.targetRhsNodeId) entry.targetRhsNodeId = rule.rhs.nodes[0]?.id ?? null
            commit()
          }}
        >
          {EMBED_STRATEGIES.map((s) => (
            <option key={s.v} value={s.v}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
      {strategy === 'redirectTo' && (
        <Field label="Redirect target (RHS node)">
          <NodePicker
            value={er?.targetRhsNodeId}
            placeholder=", pick a node ,"
            options={rule.rhs.nodes.map((n) => ({
              id: n.id,
              label: `${n.label || '?'} · ${n.id.slice(-4)} ${n.mapFrom ? '(kept)' : '(new)'}`,
            }))}
            onChange={(id) => {
              ensure().targetRhsNodeId = id
              commit()
            }}
          />
        </Field>
      )}
      {strategy === 'redirectToAll' && newRhsNodes.length === 0 && (
        <div className="insp-note">No new RHS nodes to redirect to , add one, or use “redirect to a node”.</div>
      )}
      {strategy !== 'remove' && (
        <>
          <Field label="Only edges labelled (blank = all)">
            <input
              value={er?.edgeLabelFilter ?? ''}
              placeholder="any label"
              onChange={(e) => {
                ensure().edgeLabelFilter = e.target.value || null
                commit()
              }}
            />
          </Field>
          <Field label="Relabel redirected edges (blank = keep)">
            <input
              value={er?.newEdgeLabel ?? ''}
              placeholder="keep original"
              onChange={(e) => {
                ensure().newEdgeLabel = e.target.value || null
                commit()
              }}
            />
          </Field>
        </>
      )}
    </>
  )
}

/** Edits the predicate list of a pattern node OR a pattern edge (both carry
 *  the same `predicates` array, and the engine checks both when matching). */
function PredicateEditor({ pn, commit }: { pn: Pick<PatternNode, 'predicates'>; commit: () => void }) {
  pn.predicates = pn.predicates ?? []
  return (
    <div className="pred-list">
      {pn.predicates.map((pred, i) => (
        <div className="pred-row" key={i}>
          <input
            className="pred-key"
            value={pred.key}
            placeholder="key"
            onChange={(e) => {
              pred.key = e.target.value
              commit()
            }}
          />
          <select
            value={pred.op}
            onChange={(e) => {
              pred.op = e.target.value as PredicateOp
              commit()
            }}
          >
            {OPS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <ValueOrGlobalInput
            value={pred.value}
            disabled={pred.op === 'exists' || pred.op === 'absent'}
            onChange={(v) => {
              pred.value = v
              commit()
            }}
          />
          <button
            className="icon-btn"
            onClick={() => {
              pn.predicates!.splice(i, 1)
              commit()
            }}
          >
            <X size={13} />
          </button>
        </div>
      ))}
      <button
        className="small"
        onClick={() => {
          pn.predicates!.push({ key: '', op: 'eq', value: '' })
          commit()
        }}
      >
        <Plus size={13} /> predicate
      </button>
    </div>
  )
}

function RhsExtras({ rule, rn, commit }: { rule: Rule; rn: RhsNode; commit: () => void }) {
  return (
    <>
      <div className="insp-note">
        {rn.mapFrom
          ? 'Preserves LHS node , relabels/keeps it. (drag the ↦ line to remap)'
          : 'New node , created by this rule.'}
      </div>
      <h5>Set properties (on apply)</h5>
      <SetPropsEditor rule={rule} target={rn} commit={commit} />
    </>
  )
}

function SetPropsEditor({ rule, target, commit }: { rule: Rule; target: PropTarget; commit: () => void }) {
  target.setProps = target.setProps ?? {}
  const [newKey, setNewKey] = useState('')
  return (
    <div className="pred-list">
      {Object.entries(target.setProps).map(([key, expr]) => (
        <ExprRow key={key} rule={rule} target={target} propKey={key} expr={expr} commit={commit} />
      ))}
      <div className="pred-row">
        <input className="pred-key" placeholder="new key" value={newKey} onChange={(e) => setNewKey(e.target.value)} />
        <button
          className="small"
          onClick={() => {
            const k = newKey.trim()
            if (!k) return
            target.setProps![k] = { kind: 'literal', value: '' }
            setNewKey('')
            commit()
          }}
        >
          <Plus size={13} /> set prop
        </button>
      </div>
    </div>
  )
}

/**
 * One Set-property (or Set-global) row: the key, the expression as plain text,
 * an Edit button that opens the full editor in a floating panel, and remove.
 */
function ExprRow({
  rule,
  target,
  propKey,
  expr,
  commit,
}: {
  rule: Rule
  target: PropTarget
  propKey: string
  expr: PropExpr
  commit: () => void
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const text = exprText(expr, rule.lhs.nodes)
  return (
    <div className="pred-row expr-row">
      <span className="prop-key">{propKey}</span>
      <span className="expr-summary" title={text} onClick={(e) => setAnchor(e.currentTarget)}>
        {text}
      </span>
      <button
        className="icon-btn"
        title="Edit this property"
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        <Pencil size={12} />
      </button>
      <button
        className="icon-btn"
        title="Remove"
        onClick={() => {
          delete target.setProps![propKey]
          commit()
        }}
      >
        <X size={12} />
      </button>
      {anchor && (
        <FloatingPanel title={propKey} anchor={anchor} onClose={() => setAnchor(null)}>
          <ExprFields rule={rule} target={target} propKey={propKey} expr={expr} commit={commit} />
        </FloatingPanel>
      )}
    </div>
  )
}

/**
 * Turns a pattern edge into a path link: the two ends must be joined by a
 * chain of any number of nodes (check only, the chain is left alone).
 */
function PathLinkEditor({ edge, commit }: { edge: PatternEdge; commit: () => void }) {
  const path = edge.path
  return (
    <>
      <Field label="Path link (any number of nodes between)">
        <input
          type="checkbox"
          checked={!!path}
          onChange={(e) => {
            if (e.target.checked) edge.path = { min: 1 }
            else delete edge.path
            commit()
          }}
        />
      </Field>
      {path && (
        <ExprReachContext.Provider value={GLOBALS_ONLY}>
          <div className="insp-note">
            Holds when the fewest steps between the two ends is within min to max. Only checked: the nodes in between
            are not matched or changed{edge.directed ? ', and steps follow the link direction' : ''}. Predicates below
            do not apply to a path link.
          </div>
          <Field label="Min steps">
            <ValueOrGlobalInput
              numeric
              offset={false}
              placeholder="1"
              value={fromOffset(path.min, 1)}
              onChange={(v) => {
                path.min = isGlobalRef(v) || isExprRef(v) ? toOffset(v) : Math.max(0, Number(v) || 0)
                commit()
              }}
            />
          </Field>
          <Field label="Max steps (blank = no limit)">
            <ValueOrGlobalInput
              numeric={false}
              offset={false}
              placeholder="no limit"
              value={fromOffset(path.max, '')}
              onChange={(v) => {
                if (isGlobalRef(v) || isExprRef(v)) path.max = toOffset(v)
                else if (v === '' || v === null || Number.isNaN(Number(v))) delete path.max
                else path.max = Number(v)
                commit()
              }}
            />
          </Field>
          <Field label="Through nodes labelled (blank = any)">
            <input
              value={path.via ?? ''}
              placeholder="any label"
              onChange={(e) => {
                if (e.target.value) path.via = e.target.value
                else delete path.via
                commit()
              }}
            />
          </Field>
        </ExprReachContext.Provider>
      )}
    </>
  )
}

function EdgeInspector({
  rule,
  panel,
  id,
  commit,
  onDelete,
}: {
  rule: Rule
  panel: PanelId
  id: string
  commit: () => void
  onDelete: () => void
}) {
  const edge = edgesOf(rule, panel).find((e) => e.id === id)
  if (!edge) return null
  return (
    <div className="insp">
      <h4>{panelLabel(panel)} edge</h4>
      <Field label="Label (blank = any when matching)">
        <input
          value={edge.label}
          onChange={(e) => {
            edge.label = e.target.value
            commit()
          }}
        />
      </Field>
      <Field label="Direction">
        <div className="dir-row">
          <div className="segmented">
            <button
              className={'seg' + (edge.directed ? ' active' : '')}
              onClick={() => {
                edge.directed = true
                commit()
              }}
            >
              <ArrowRight size={13} /> Directed
            </button>
            <button
              className={'seg' + (!edge.directed ? ' active' : '')}
              onClick={() => {
                edge.directed = false
                commit()
              }}
            >
              <Minus size={13} /> Undirected
            </button>
          </div>
          <button
            className="ghost small"
            title="Reverse the edge (swap source & target)"
            disabled={!edge.directed}
            onClick={() => {
              const s = edge.source
              edge.source = edge.target
              edge.target = s
              commit()
            }}
          >
            <ArrowLeftRight size={13} /> Flip
          </button>
        </div>
      </Field>
      {isPattern(panel) && (
        <>
          <Field label="Ignore direction when matching">
            <input
              type="checkbox"
              checked={!!(edge as PatternEdge).anyDirection}
              onChange={(e) => {
                ;(edge as PatternEdge).anyDirection = e.target.checked
                commit()
              }}
            />
          </Field>
          <PathLinkEditor edge={edge as PatternEdge} commit={commit} />
          <h5>Property predicates</h5>
          <PredicateEditor pn={edge as PatternEdge} commit={commit} />
        </>
      )}
      {panel === 'rhs' && (
        <>
          <h5>Set properties (on apply)</h5>
          <div className="insp-note">
            {(edge as RhsEdge).mapFrom
              ? 'Merged onto the matched edge when the rule fires.'
              : 'Set on the edge this rule creates.'}
          </div>
          <SetPropsEditor rule={rule} target={edge as RhsEdge} commit={commit} />
          {(edge as RhsEdge).mapFrom && (
            <button
              className="small"
              onClick={() => {
                ;(edge as RhsEdge).mapFrom = null
                commit()
              }}
            >
              Remove link mapping
            </button>
          )}
        </>
      )}
      <button className="danger small" onClick={onDelete}>
        Delete edge
      </button>
    </div>
  )
}

function MapInspector({ rule, rhsNodeId, onDelete }: { rule: Rule; rhsNodeId: string; onDelete: () => void }) {
  const n = rule.rhs.nodes.find((x) => x.id === rhsNodeId)
  if (!n) return null
  return (
    <div className="insp">
      <h4>Morphism (LHS ↦ RHS)</h4>
      <div className="insp-note">
        This RHS node preserves the matched LHS node. Remove the mapping to make it a freshly-created node instead.
      </div>
      <button className="danger small" onClick={onDelete}>
        Remove mapping
      </button>
    </div>
  )
}
