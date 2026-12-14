import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, Link2, Unlink } from 'lucide-react'
import type { Rule } from 'graph-grammar'
import { useAppEvent } from '../../AppContext.tsx'
import { linkedWith, toRoman } from '../../links.ts'

const SHOWN = 40

/**
 * The link buttons on a rule's title bar. Rules that share a number are the
 * options of one decision. `Open Links` (linked rules only, named I, II...) puts the
 * whole set on the canvas; `Add Link` opens a menu to link another rule, jump to a
 * rule in the set, or leave the set.
 */
export function LinkMenu({ rule }: { rule: Rule }) {
  const app = useAppEvent('rules')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  // The pop-up is drawn outside the canvas: a foreignObject only passes clicks
  // to what is inside its own box, so a menu hanging below the bar could not be used.
  const [at, setAt] = useState({ right: 0, top: 0 })

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const t = e.target as Node
      if (!box.current?.contains(t) && !pop.current?.contains(t)) setOpen(false)
    }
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
      {rule.link !== undefined && (
        <button
          className="small link-btn on"
          title={`Put ${others.map((r) => r.name).join(', ')} on the canvas`}
          onClick={() => app.openLinked(rule.id)}
        >
          <ExternalLink size={12} /> Open Links {toRoman(rule.link)}
        </button>
      )}
      <button
        ref={button}
        className="small link-btn"
        title="Link this rule to the other options of its decision, or take it out of the set"
        onClick={() => {
          if (!open && button.current) {
            const r = button.current.getBoundingClientRect()
            setAt({ right: Math.max(4, window.innerWidth - r.right), top: r.bottom + 4 })
          }
          setOpen(!open)
        }}
      >
        <Link2 size={12} /> Add Link
      </button>
      {open &&
        createPortal(
          <div ref={pop} className="link-pop" style={{ right: at.right, top: at.top }}>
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
          </div>,
          button.current?.closest('.gg-root') ?? document.body,
        )}
    </div>
  )
}
