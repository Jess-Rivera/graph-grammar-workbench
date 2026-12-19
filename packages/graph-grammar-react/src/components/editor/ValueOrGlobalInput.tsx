import { useEffect, useId, useState } from 'react'
import { X } from 'lucide-react'
import type { ExprRef, GlobalRef, Offset, PropValue } from 'graph-grammar'
import { isExprRef, isGlobalRef } from 'graph-grammar'
import { useApp } from '../../AppContext.tsx'
import { coerce } from '../../util.ts'
import { useExprCheck } from './exprCheck.ts'

/** Marks a global in the value box's suggestion list and on its tag. */
const GLOBAL_MARK = '◆'

/** Starts an expression in a value box, the way a spreadsheet formula does. */
export const EXPR_MARK = '='

type Value = PropValue | PropValue[] | GlobalRef | ExprRef | undefined
export type BoxValue = PropValue | GlobalRef | ExprRef

/** A value box's output as an offset: a number, a global, or an expression. Empty or 0 gives undefined. */
export function toOffset(v: BoxValue): Offset | undefined {
  if (isGlobalRef(v)) return { global: v.global }
  if (isExprRef(v)) return { expr: v.expr }
  return Number(v) || undefined
}

/** An offset as a value box's input. */
export function fromOffset(o: Offset | undefined, fallback: PropValue = 0): Value {
  if (o === undefined) return fallback
  if (typeof o === 'number') return o
  return isExprRef(o) ? { expr: o.expr } : { global: o.global }
}

/**
 * One value box that holds a fixed value, a grammar global, or an expression.
 * Type a value as usual; open the box's list and pick a global (it shows as a
 * tag, switch it with the tag's list, clear it with ✕, with a `+n` offset
 * beside it); or start with `=` to type an expression (`=pathLen / 2`).
 * `numeric` keeps fixed values numbers (for random bounds); `offset={false}`
 * hides the offset box; `expr={false}` turns expressions off.
 */
export function ValueOrGlobalInput({
  value,
  onChange,
  numeric = false,
  disabled = false,
  placeholder = 'value',
  offset = true,
  expr = true,
}: {
  value: Value
  onChange: (v: BoxValue) => void
  numeric?: boolean
  disabled?: boolean
  placeholder?: string
  offset?: boolean
  expr?: boolean
}) {
  const app = useApp()
  const listId = useId()
  const names = app.globals.map((g) => g.name)
  const parse = (raw: string): PropValue => (numeric ? Number(raw) || 0 : coerce(raw))
  // The typed text is a local draft, so a half-typed "-" or "1." is not lost to
  // number parsing; it follows outside changes (undo, another rule selected).
  const shown = value == null || isGlobalRef(value) ? '' : isExprRef(value) ? EXPR_MARK + value.expr : String(value)
  const [draft, setDraft] = useState(shown)
  useEffect(() => {
    setDraft((d) => (d.trim() === shown.trim() || parse(d) === value ? d : shown))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])
  const exprSrc = isExprRef(value) ? value.expr : null
  const problems = useExprCheck(exprSrc)

  if (isGlobalRef(value)) {
    const missing = !names.includes(value.global)
    return (
      <span className="value-combo">
        <span className={'global-tag' + (missing ? ' missing' : '')} title="Grammar global">
          {GLOBAL_MARK}
          <select value={value.global} onChange={(e) => onChange({ ...value, global: e.target.value })}>
            {missing && <option value={value.global}>{value.global} (missing)</option>}
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <button className="icon-btn" title="Use a fixed value instead" onClick={() => onChange(numeric ? 0 : '')}>
            <X size={11} />
          </button>
        </span>
        {offset && (
          <OffsetInput
            title="Added to the global: a number (negative subtracts) or another global"
            value={value.add}
            onChange={(add) => onChange({ ...value, add })}
          />
        )}
      </span>
    )
  }

  return (
    <span className="value-combo">
      <input
        className={'pred-val' + (exprSrc !== null ? ' expr-input' : '') + (problems.length ? ' expr-bad' : '')}
        list={names.length && exprSrc === null ? listId : undefined}
        value={draft}
        placeholder={names.length ? `${placeholder} or ${GLOBAL_MARK} global` : placeholder}
        title={
          problems.length
            ? problems.join('\n')
            : exprSrc !== null
              ? 'Expression'
              : expr
                ? `A value, a ${GLOBAL_MARK} global, or ${EXPR_MARK} for an expression`
                : undefined
        }
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value
          setDraft(raw)
          if (expr && raw.trimStart().startsWith(EXPR_MARK)) {
            onChange({ expr: raw.trimStart().slice(EXPR_MARK.length).trim() })
            return
          }
          const picked = raw.startsWith(GLOBAL_MARK + ' ') ? raw.slice(GLOBAL_MARK.length + 1) : null
          if (picked !== null && names.includes(picked)) onChange({ global: picked })
          else onChange(parse(raw))
        }}
      />
      {names.length > 0 && (
        <datalist id={listId}>
          {names.map((n) => (
            <option key={n} value={`${GLOBAL_MARK} ${n}`} />
          ))}
        </datalist>
      )}
    </span>
  )
}

/**
 * The `+` offset after a global or a prop: a number, or another global (its
 * value is added). Empty or 0 means no offset.
 */
export function OffsetInput({
  value,
  onChange,
  title,
}: {
  value: Offset | undefined
  onChange: (v: Offset | undefined) => void
  title: string
}) {
  return (
    <span className="offset-input" title={title}>
      <span className="offset-plus">+</span>
      <ValueOrGlobalInput
        numeric
        offset={false}
        placeholder="0"
        value={fromOffset(value)}
        onChange={(v) => onChange(toOffset(v))}
      />
    </span>
  )
}
