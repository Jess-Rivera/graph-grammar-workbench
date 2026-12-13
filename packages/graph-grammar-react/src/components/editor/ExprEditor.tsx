import type { PropBound, PropExpr, Rule } from 'graph-grammar'
import { isExprRef, isGapRef, isGlobalRef, EXPR_FUNCTIONS } from 'graph-grammar'
import { NodePicker } from './NodePicker.tsx'
import { OffsetInput, ValueOrGlobalInput, fromOffset, toOffset } from './ValueOrGlobalInput.tsx'
import { ExprTextInput } from './ExprTextInput.tsx'
import { defaultExpr } from './model.ts'
import { exprText } from './exprText.ts'

// ============================================================================
// The Set-property editor that lives in the floating panel: one line per part
// of the expression, with a part's own fields indented beneath it. The
// inspector row only shows the text form and an Edit button.
// ============================================================================

const DOT = '·'
const MINUS = '−'
const TIMES = '×'

// `global` is not listed: a `literal` value box also takes a global (and then
// the expression becomes kind `global`), so both show as `literal`.
const EXPR_KINDS: PropExpr['kind'][] = ['literal', 'expr', 'copy', 'increment', 'randInt', 'randFloat', 'counter']
const KIND_LABEL: Partial<Record<PropExpr['kind'], string>> = { expr: 'expression' }

type LhsNodes = Rule['lhs']['nodes']

const nodeOptions = (lhs: LhsNodes) =>
  lhs.map((n) => ({ id: n.id, label: `${n.label || '?'} ${DOT} ${n.id.slice(-4)}` }))

/** One labelled line; `child` indents it under the line above. */
function Line({
  label,
  child,
  title,
  children,
}: {
  label: string
  child?: boolean
  title?: string
  children: React.ReactNode
}) {
  return (
    <div className={'xe-line' + (child ? ' xe-child' : '')} title={title}>
      <span className="xe-label">{label}</span>
      <span className="xe-fields">{children}</span>
    </div>
  )
}

/** Every part of one Set-property expression, a line each. Writes go straight
 *  into `target.setProps[propKey]`, then `commit()`. */
export function ExprFields({
  rule,
  target,
  propKey,
  expr,
  commit,
}: {
  rule: Rule
  target: { setProps?: Record<string, PropExpr> }
  propKey: string
  expr: PropExpr
  commit: () => void
}) {
  const lhs = rule.lhs.nodes
  const set = (next: PropExpr) => {
    target.setProps![propKey] = next
    commit()
  }
  return (
    <div className="xe">
      <Line label="type">
        <select
          value={expr.kind === 'global' ? 'literal' : expr.kind}
          onChange={(e) => set(defaultExpr(e.target.value as PropExpr['kind']))}
        >
          {EXPR_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k] ?? k}
            </option>
          ))}
        </select>
      </Line>

      {(expr.kind === 'literal' || expr.kind === 'global') && (
        <Line label="value">
          <ValueOrGlobalInput
            value={expr.kind === 'global' ? { global: expr.name, add: expr.add } : expr.value}
            onChange={(v) =>
              set(
                isGlobalRef(v)
                  ? { kind: 'global', name: v.global, add: v.add }
                  : isExprRef(v)
                    ? { kind: 'expr', src: v.expr }
                    : { kind: 'literal', value: v },
              )
            }
          />
        </Line>
      )}

      {expr.kind === 'expr' && (
        <>
          <Line label="=">
            <ExprTextInput value={expr.src} onChange={(src) => set({ ...expr, src })} />
          </Line>
          <div className="insp-note">
            Globals by name, matched nodes as <code>name.key</code>
            {target && 'mapFrom' in target && target.mapFrom ? (
              <>
                , this node as <code>this.key</code>
              </>
            ) : null}
            . Reads the values from before the rule fired. Functions: {Object.keys(EXPR_FUNCTIONS).join(', ')}.
          </div>
        </>
      )}

      {(expr.kind === 'copy' || expr.kind === 'increment') && (
        <>
          <Line label="node" title="Read from this matched LHS node">
            <NodePicker
              className="pred-val"
              value={expr.from}
              placeholder={lhs.length ? ', from node ,' : ', no LHS nodes ,'}
              options={nodeOptions(lhs)}
              onChange={(id) => set({ ...expr, from: id })}
            />
          </Line>
          <Line label="key">
            <input
              className="pred-val"
              placeholder="key"
              value={expr.key ?? ''}
              onChange={(e) => set({ ...expr, key: e.target.value })}
            />
          </Line>
        </>
      )}
      {expr.kind === 'increment' && (
        <Line label="by">
          <input
            className="pred-val"
            type="number"
            value={expr.by ?? 1}
            onChange={(e) => set({ ...expr, by: Number(e.target.value) })}
          />
        </Line>
      )}

      {(expr.kind === 'randInt' || expr.kind === 'randFloat') && (
        <>
          <BoundLines title="min" lhs={lhs} value={expr.min} onChange={(min) => set({ ...expr, min })} />
          <BoundLines title="max" lhs={lhs} value={expr.max} onChange={(max) => set({ ...expr, max })} />
        </>
      )}

      {expr.kind === 'counter' && <div className="insp-note">The run's counter: 1, 2, 3 and so on, one per write.</div>}

      <div className="xe-preview" title="Text form">
        = {exprText(expr, lhs)}
      </div>
    </div>
  )
}

/**
 * One randInt / randFloat bound: a line to pick what it is (a number or
 * global, a node prop, or a gap), then that kind's fields indented below.
 *   #     a fixed number or a global (+ an offset)
 *   prop  a prop of a matched LHS node + an offset
 *   gap   (|A.key − B.key| + n) × m + x
 */
function BoundLines({
  title,
  lhs,
  value,
  onChange,
}: {
  title: string
  lhs: LhsNodes
  value: PropBound
  onChange: (v: PropBound) => void
}) {
  const mode = typeof value === 'number' || isGlobalRef(value) ? 'num' : isGapRef(value) ? 'gap' : 'prop'
  // Switching modes keeps a prop key already typed, so prop to gap starts on the same key.
  const keptKey = typeof value === 'object' && 'key' in value ? value.key : ''
  const opts = nodeOptions(lhs)
  return (
    <>
      <Line label={title}>
        <select
          value={mode}
          onChange={(e) => {
            const next = e.target.value
            if (next === 'prop') onChange({ from: lhs[0]?.id ?? '', key: keptKey, add: 0 })
            else if (next === 'gap')
              onChange({
                gap: {
                  a: { from: lhs[0]?.id ?? '', key: keptKey },
                  b: { from: lhs[1]?.id ?? lhs[0]?.id ?? '', key: keptKey },
                },
              })
            else onChange(0)
          }}
        >
          <option value="num">{title} #</option>
          <option value="prop">{title} prop</option>
          <option value="gap">{title} gap</option>
        </select>
      </Line>

      {mode === 'num' && (
        <Line label="value" child>
          <ValueOrGlobalInput
            numeric
            expr={false}
            value={typeof value === 'number' || isGlobalRef(value) ? value : 0}
            placeholder={title}
            onChange={(v) => onChange(isGlobalRef(v) ? v : Number(v) || 0)}
          />
        </Line>
      )}

      {!isGapRef(value) && typeof value === 'object' && !isGlobalRef(value) && (
        <>
          <Line label="node" child title="Read from this matched LHS node">
            <NodePicker
              className="pred-val"
              value={value.from}
              placeholder=", from node ,"
              options={opts}
              onChange={(id) => onChange({ ...value, from: id })}
            />
            <input
              className="pred-val"
              placeholder="key"
              value={value.key}
              onChange={(e) => onChange({ ...value, key: e.target.value })}
            />
          </Line>
          <Line label="+" child>
            <OffsetInput
              title="Added to the prop: a number (negative subtracts) or a global"
              value={value.add}
              onChange={(add) => onChange({ ...value, add })}
            />
          </Line>
        </>
      )}

      {isGapRef(value) && (
        <>
          {(['a', 'b'] as const).map((side) => (
            <Line key={side} label={side === 'a' ? '| A' : `${MINUS} B`} child>
              <NodePicker
                className="pred-val"
                title={`${title}: gap node ${side.toUpperCase()}`}
                value={value.gap[side].from}
                placeholder=", node ,"
                options={opts}
                onChange={(id) =>
                  onChange({ ...value, gap: { ...value.gap, [side]: { ...value.gap[side], from: id } } })
                }
              />
              <input
                className="pred-val"
                placeholder="key"
                value={value.gap[side].key}
                onChange={(e) =>
                  onChange({ ...value, gap: { ...value.gap, [side]: { ...value.gap[side], key: e.target.value } } })
                }
              />
            </Line>
          ))}
          <Line label="| + n" child title="Added to the gap before scaling: a number or a global">
            <OffsetInput
              title="Added to the gap before scaling"
              value={value.add}
              onChange={(add) => onChange({ ...value, add })}
            />
          </Line>
          <Line label={`${TIMES} m`} child title="Scales the padded gap: a number or a global (1 = no scaling)">
            <ValueOrGlobalInput
              numeric
              offset={false}
              placeholder="1"
              value={fromOffset(value.mul, 1)}
              onChange={(v) => {
                const mul = isGlobalRef(v) || isExprRef(v) ? toOffset(v) : Number(v)
                onChange({ ...value, mul: mul === 1 ? undefined : mul })
              }}
            />
          </Line>
          <Line label="+ x" child title="Added after scaling: a number or a global">
            <OffsetInput
              title="Added after scaling"
              value={value.plus}
              onChange={(plus) => onChange({ ...value, plus })}
            />
          </Line>
        </>
      )}
    </>
  )
}
