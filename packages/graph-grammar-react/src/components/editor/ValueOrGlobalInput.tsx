import { useEffect, useId, useState } from 'react'
import { X } from 'lucide-react'
import type { GlobalRef, PropValue } from 'graph-grammar'
import { isGlobalRef } from 'graph-grammar'
import { useApp } from '../../AppContext.tsx'
import { coerce } from '../../util.ts'

/** Marks a global in the value box's suggestion list and on its tag. */
const GLOBAL_MARK = '◆'

type Value = PropValue | PropValue[] | GlobalRef | undefined

/**
 * One value box that holds either a fixed value or a grammar global. Type a
 * value as usual, or open the box's list and pick a global; a picked global
 * shows as a tag (switch it with the tag's list, clear it with ✕) with a `+n`
 * offset beside it. `numeric` keeps fixed values numbers (for random bounds).
 */
export function ValueOrGlobalInput({
  value,
  onChange,
  numeric = false,
  disabled = false,
  placeholder = 'value',
}: {
  value: Value
  onChange: (v: PropValue | GlobalRef) => void
  numeric?: boolean
  disabled?: boolean
  placeholder?: string
}) {
  const app = useApp()
  const listId = useId()
  const names = app.globals.map((g) => g.name)
  const parse = (raw: string): PropValue => (numeric ? Number(raw) || 0 : coerce(raw))
  // The typed text is a local draft, so a half-typed "-" or "1." is not lost to
  // number parsing; it follows outside changes (undo, another rule selected).
  const shown = value == null || isGlobalRef(value) ? '' : String(value)
  const [draft, setDraft] = useState(shown)
  useEffect(() => {
    setDraft((d) => (parse(d) === value ? d : shown))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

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
        <input
          className="bound-add"
          type="number"
          title="Added to the global (use a negative number to subtract)"
          value={value.add ?? 0}
          onChange={(e) => onChange({ ...value, add: Number(e.target.value) || undefined })}
        />
      </span>
    )
  }

  return (
    <span className="value-combo">
      <input
        className="pred-val"
        list={names.length ? listId : undefined}
        value={draft}
        placeholder={names.length ? `${placeholder} or ${GLOBAL_MARK} global` : placeholder}
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value
          setDraft(raw)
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
