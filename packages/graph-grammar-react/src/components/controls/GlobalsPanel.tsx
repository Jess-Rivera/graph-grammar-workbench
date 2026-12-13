import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { GlobalVar } from 'graph-grammar'
import { useApp, useAppEvent } from '../../AppContext.tsx'
import { CollapsibleGroup } from '../Collapsible.tsx'
import { coerce } from '../../util.ts'

/**
 * The grammar's globals: named values any rule can read without a node for
 * them in its pattern. A global is protected (read-only) unless "writable" is
 * ticked; only writable globals can be changed by a rule's "Set globals".
 * "now" is the current run's value, which a writable global can move away from
 * its start value; Reset puts it back.
 */
export function GlobalsPanel() {
  const app = useAppEvent('config', 'graph', 'grammar')
  const [collapsed, setCollapsed] = useState(false)
  const globals = app.globals

  return (
    <section className="panel-section">
      <CollapsibleGroup title="Globals" collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)}>
        <div className="settings-body globals-panel">
          {globals.length === 0 && (
            <div className="insp-note">
              No globals yet. A global is a named value any rule can compare against or (if writable) change.
            </div>
          )}
          {globals.length > 0 && (
            <div className="globals-head" aria-hidden>
              <span>name</span>
              <span>start</span>
              <span title="Ticked: rules may change it. Unticked: protected (read-only).">writable</span>
              <span>now</span>
              <span />
            </div>
          )}
          {globals.map((g) => (
            <GlobalRow key={g.name} global={g} runValue={app.engine.globals[g.name]} />
          ))}
          <button className="small" onClick={() => app.addGlobal()}>
            <Plus size={13} /> global
          </button>
        </div>
      </CollapsibleGroup>
    </section>
  )
}

function GlobalRow({ global, runValue }: { global: GlobalVar; runValue: GlobalVar['value'] | undefined }) {
  const app = useApp()
  // The name commits on blur / Enter, so a rename never runs per keystroke
  // (each rename rewrites every rule reference).
  const [draftName, setDraftName] = useState(global.name)
  const commitName = () => {
    const next = draftName.trim()
    if (next === global.name) return
    if (!app.renameGlobal(global.name, next)) setDraftName(global.name)
  }
  // The start value is a local draft so typing "1." or "-" is not lost to
  // coercion, and it follows outside changes (undo, a grammar load).
  const shown = global.value == null ? '' : String(global.value)
  const [draftValue, setDraftValue] = useState(shown)
  useEffect(() => {
    setDraftValue((draft) => (coerce(draft) === global.value ? draft : shown))
  }, [global.value, shown])
  const moved = runValue !== undefined && runValue !== global.value

  return (
    <div className="globals-row">
      <input
        className="pred-key"
        value={draftName}
        title="Global name (rules referring to it are renamed too)"
        onChange={(e) => setDraftName(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
      <input
        className="pred-val"
        value={draftValue}
        title="Start value: every run starts from it"
        onChange={(e) => {
          setDraftValue(e.target.value)
          app.setGlobalValue(global.name, coerce(e.target.value))
        }}
      />
      <input
        type="checkbox"
        checked={global.writable}
        title={global.writable ? 'Writable: rules may change it' : 'Protected: read-only'}
        onChange={(e) => app.setGlobalWritable(global.name, e.target.checked)}
      />
      <span className={'globals-now' + (moved ? ' moved' : '')} title="The current run's value">
        {runValue === undefined ? '–' : String(runValue)}
      </span>
      <button
        className="icon-btn"
        title="Delete global"
        onClick={() => {
          if (confirm(`Delete global “${global.name}”? Rules that use it will be flagged.`))
            app.removeGlobal(global.name)
        }}
      >
        <X size={13} />
      </button>
    </div>
  )
}
