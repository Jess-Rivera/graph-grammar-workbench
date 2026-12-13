import { useEffect, useState } from 'react'
import { useExprCheck } from './exprCheck.ts'

/**
 * A text box for one expression, checked as you type: a red outline and the
 * problems as a tooltip and a line below when it does not parse or names
 * something that is not there.
 */
export function ExprTextInput({
  value,
  onChange,
  placeholder = 'e.g. pathLen / 2',
  autoFocus,
}: {
  value: string
  onChange: (src: string) => void
  placeholder?: string
  autoFocus?: boolean
}) {
  // A local draft so typing is never fought by the round trip through the store.
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft((d) => (d === value ? d : value)), [value])
  const problems = useExprCheck(draft.trim() === '' ? null : draft)
  return (
    <span className="expr-text">
      <input
        className={'pred-val expr-input' + (problems.length ? ' expr-bad' : '')}
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        autoFocus={autoFocus}
        title={problems.join('\n') || undefined}
        onChange={(e) => {
          setDraft(e.target.value)
          onChange(e.target.value)
        }}
      />
      {problems.length > 0 && <span className="expr-problem">{problems[0]}</span>}
    </span>
  )
}
