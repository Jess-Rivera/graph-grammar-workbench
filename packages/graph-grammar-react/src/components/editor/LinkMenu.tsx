import { useEffect, useRef, useState } from 'react'
import { Link2, Unlink } from 'lucide-react'
import type { Rule } from 'graph-grammar'
import { useAppEvent } from '../../AppContext.tsx'
import { linkedWith, toRoman } from '../../links.ts'

const SHOWN = 40

/**
 * The `Linked` button on a rule's title bar. Rules that share a number are the
 * options of one decision. For a linked rule the button names the set (I, II...)
 * and opens a menu to jump to the other rules in it, add one more, or leave the
 * set. For a rule on its own it reads `Link…` and starts one.
 */
export function LinkMenu({ rule }: { rule: Rule }) {
  const app = useAppEvent('rules')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const others = linkedWith(app.grammar, rule)
  const q = query.trim().toLowerCase()
  const candidates = app.grammar.rules
    .filter((r) => r.id !== rule.id && (rule.link === undefined || r.link !== rule.link))
    .filter((r) => !q || r.name.toLowerCase().includes(q))

  return (
    <div className="link-menu" ref={box}>
      <button
        className={'small link-btn' + (rule.link !== undefined ? ' on' : '')}
        title={
          rule.link !== undefined
            ? `Linked with ${others.map((r) => r.name).join(', ')}`
            : 'Link this rule to the other options of its decision'
        }
        onClick={() => {
          // a linked rule puts its whole decision set on the canvas
          if (rule.link !== undefined) app.openLinked(rule.id)
          setOpen(!open)
        }}
      >
        <Link2 size={12} /> {rule.link !== undefined ? `Linked ${toRoman(rule.link)}` : 'Link…'}
      </button>
      {open && (
        <div className="link-pop">
          {others.length > 0 && (
            <>
              <div className="link-head">Linked rules</div>
              {others.map((r) => (
                <button
                  key={r.id}
                  className="link-item"
                  onClick={() => {
                    setOpen(false)
                    app.openRule(r.id)
                  }}
                >
                  <span className="rule-swatch" style={{ background: r.color || '#7b5dcd' }} />
                  {r.name}
                </button>
              ))}
            </>
          )}
          <div className="link-head">{rule.link !== undefined ? 'Add another rule' : 'Link to'}</div>
          <input
            className="link-filter"
            placeholder="Find a rule…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="link-list">
            {candidates.slice(0, SHOWN).map((r) => (
              <button
                key={r.id}
                className="link-item"
                title={
                  r.link !== undefined ? `Already linked ${toRoman(r.link)}: its whole set joins this one` : undefined
                }
                onClick={() => {
                  app.linkRules(rule.id, r.id)
                  setQuery('')
                }}
              >
                <span className="rule-swatch" style={{ background: r.color || '#7b5dcd' }} />
                {r.name}
                {r.link !== undefined && <span className="link-chip">{toRoman(r.link)}</span>}
              </button>
            ))}
            {candidates.length === 0 && <div className="empty-hint">No other rules</div>}
            {candidates.length > SHOWN && <div className="empty-hint">Type to narrow the list</div>}
          </div>
          {rule.link !== undefined && (
            <button
              className="link-item link-leave"
              onClick={() => {
                app.unlinkRule(rule.id)
                setOpen(false)
              }}
            >
              <Unlink size={12} /> Unlink this rule
            </button>
          )}
        </div>
      )}
    </div>
  )
}
