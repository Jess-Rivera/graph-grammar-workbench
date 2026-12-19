import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// ============================================================================
// A plain-text box for rule text: line numbers, problems per line, and an
// autocomplete list at the caret (like Notepad++). Type part of a name to
// see matches; after `name.` it lists that node's props. Up/Down pick,
// Enter or Tab take it, Esc closes.
// ============================================================================

export interface Suggestion {
  /** What gets inserted. */
  text: string
  /** Grey hint beside it (e.g. "node, kept → Corridor", "global", "function"). */
  hint?: string
}

export interface CodeBoxProblem {
  line: number
  message: string
}

/** The suggestions for what is being typed: a word, or a prop after `ref.`. */
export type Suggest = (ctx: { word: string; ref: string | null; lineStart: string }) => Suggestion[]

const MAX_SHOWN = 10

/** Pixel position of a character offset inside a textarea (mirror-div method). */
function caretXY(ta: HTMLTextAreaElement, pos: number): { x: number; y: number; h: number } {
  const div = document.createElement('div')
  const cs = getComputedStyle(ta)
  for (const p of [
    'boxSizing',
    'width',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'tabSize',
  ] as const)
    div.style[p] = cs[p]
  div.style.position = 'absolute'
  div.style.visibility = 'hidden'
  div.style.whiteSpace = 'pre'
  div.style.overflow = 'hidden'
  div.textContent = ta.value.slice(0, pos)
  const span = document.createElement('span')
  span.textContent = ta.value.slice(pos) || '.'
  div.appendChild(span)
  document.body.appendChild(div)
  const x = span.offsetLeft - ta.scrollLeft
  const y = span.offsetTop - ta.scrollTop
  const h = parseFloat(cs.lineHeight) || 16
  document.body.removeChild(div)
  return { x, y, h }
}

export function CodeBox({
  value,
  onChange,
  suggest,
  problems,
  placeholder,
  minRows = 4,
}: {
  value: string
  onChange: (v: string) => void
  suggest: Suggest
  problems: CodeBoxProblem[]
  placeholder?: string
  minRows?: number
}) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  // A local draft so typing is never fought by the round trip through the store.
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft((d) => (d === value ? d : value)), [value])
  const [menu, setMenu] = useState<{
    items: Suggestion[]
    index: number
    from: number
    to: number
    x: number
    y: number
  } | null>(null)

  const lineCount = Math.max(draft.split('\n').length, minRows)
  const badLines = new Map<number, string[]>()
  for (const p of problems) badLines.set(p.line, [...(badLines.get(p.line) ?? []), p.message])

  const update = (text: string) => {
    setDraft(text)
    onChange(text)
  }

  /** Work out what is being typed at the caret and refresh the list. */
  const refresh = (el: HTMLTextAreaElement, opened: boolean) => {
    const pos = el.selectionStart
    if (pos !== el.selectionEnd) return setMenu(null)
    const before = el.value.slice(0, pos)
    const lineStart = before.slice(before.lastIndexOf('\n') + 1)
    const prop = /([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*([A-Za-z0-9_]*)$/.exec(lineStart)
    const word = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(lineStart)
    // nothing typed yet: only open on request (Ctrl+Space) or right after a dot
    if (!prop && !word && !opened) return setMenu(null)
    const typed = prop ? prop[2] : (word?.[1] ?? '')
    const all = suggest({ word: typed, ref: prop ? prop[1] : null, lineStart })
    const low = typed.toLowerCase()
    const items = [
      ...all.filter((s) => s.text.toLowerCase().startsWith(low)),
      ...all.filter((s) => !s.text.toLowerCase().startsWith(low) && s.text.toLowerCase().includes(low)),
    ]
      .filter((s) => s.text !== typed)
      .slice(0, MAX_SHOWN)
    if (!items.length) return setMenu(null)
    const { x, y, h } = caretXY(el, pos - typed.length)
    setMenu({ items, index: 0, from: pos - typed.length, to: pos, x: x + el.offsetLeft, y: y + h + 2 + el.offsetTop })
  }

  const accept = (s: Suggestion) => {
    const el = ta.current
    if (!el || !menu) return
    const text = el.value.slice(0, menu.from) + s.text + el.value.slice(menu.to)
    update(text)
    const caret = menu.from + s.text.length - (s.text.endsWith('()') ? 1 : 0)
    setMenu(null)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(caret, caret)
    })
  }

  useLayoutEffect(() => {
    if (gutter.current && ta.current) gutter.current.scrollTop = ta.current.scrollTop
  })

  return (
    <div className="code-box">
      <div className="code-wrap">
        <div className="code-gutter" ref={gutter}>
          {Array.from({ length: lineCount }, (_, i) => (
            <div
              key={i}
              className={badLines.has(i + 1) ? 'code-ln bad' : 'code-ln'}
              title={badLines.get(i + 1)?.join('\n')}
            >
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          ref={ta}
          className="code-area"
          value={draft}
          rows={lineCount}
          wrap="off"
          spellCheck={false}
          placeholder={placeholder}
          onChange={(e) => {
            update(e.target.value)
            refresh(e.target, false)
          }}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
            setMenu(null)
          }}
          onBlur={() => setTimeout(() => setMenu(null), 150)}
          onClick={() => setMenu(null)}
          onKeyDown={(e) => {
            if (e.key === ' ' && e.ctrlKey) {
              e.preventDefault()
              refresh(e.currentTarget, true)
              return
            }
            if (menu) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const d = e.key === 'ArrowDown' ? 1 : -1
                setMenu({ ...menu, index: (menu.index + d + menu.items.length) % menu.items.length })
                return
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault()
                accept(menu.items[menu.index])
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                setMenu(null)
                return
              }
            }
            if (e.key === 'Tab') {
              // Tab indents instead of leaving the box.
              e.preventDefault()
              const el = e.currentTarget
              const s = el.selectionStart
              update(el.value.slice(0, s) + '  ' + el.value.slice(el.selectionEnd))
              requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2))
            }
          }}
          onKeyUp={(e) => {
            if (e.key === '.') refresh(e.currentTarget, true)
          }}
        />
        {menu && (
          <div className="code-menu" style={{ left: menu.x, top: menu.y }}>
            {menu.items.map((s, i) => (
              <div
                key={s.text}
                className={i === menu.index ? 'code-item sel' : 'code-item'}
                onMouseDown={(e) => {
                  e.preventDefault()
                  accept(s)
                }}
              >
                <span className="code-item-text">{s.text}</span>
                {s.hint && <span className="code-item-hint">{s.hint}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
      {problems.length > 0 && (
        <div className="code-problems">
          {problems.map((p, i) => (
            <div key={i} className="code-problem">
              line {p.line}: {p.message}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
