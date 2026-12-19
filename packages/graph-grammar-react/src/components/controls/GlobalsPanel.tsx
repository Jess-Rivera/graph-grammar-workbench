import { useEffect, useState } from 'react'
import { GripVertical, Plus, X } from 'lucide-react'
import type { GlobalVar } from 'graph-grammar'
import { useApp, useAppEvent } from '../../AppContext.tsx'
import { CollapsibleGroup } from '../Collapsible.tsx'
import { coerce } from '../../util.ts'

/**
 * The grammar's globals: named values any rule can read without a node for
 * them in its pattern. A global is protected (read-only) unless "writable" is
 * ticked; only writable globals can be changed by a rule's "Set globals".
 * "now" is the current run's value, which a writable global can move away from
 * its start value; Reset puts it back. Drag a row by its grip to reorder.
 */
export function GlobalsPanel() {
  const app = useAppEvent('config', 'graph', 'grammar')
  const [collapsed, setCollapsed] = useState(false)
  const globals = app.globals
  // drag-to-reorder: the row being dragged, and the row + half it is over
  const [dragName, setDragName] = useState<string | null>(null)
  const [over, setOver] = useState<{ name: string; after: boolean } | null>(null)
  const endDrag = () => {
    setDragName(null)
    setOver(null)
  }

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
              <span />
              <span>name</span>
              <span>start</span>
              <span title="Ticked: rules may change it. Unticked: protected (read-only).">writable</span>
              <span>now</span>
              <span />
            </div>
          )}
          {globals.map((g) => (
            <GlobalRow
              key={g.name}
              global={g}
              runValue={app.engine.globals[g.name]}
              dragging={dragName === g.name}
              dropEdge={over?.name === g.name && dragName !== g.name ? (over.after ? 'after' : 'before') : null}
              onDragStart={() => setDragName(g.name)}
              onDragOver={(after) => {
                if (over?.name !== g.name || over.after !== after) setOver({ name: g.name, after })
              }}
              onDrop={(after) => {
                if (dragName) app.moveGlobal(dragName, g.name, after)
                endDrag()
              }}
              onDragEnd={endDrag}
            />
          ))}
          <button className="small" onClick={() => app.addGlobal()}>
            <Plus size={13} /> global
          </button>
        </div>
      </CollapsibleGroup>
    </section>
  )
}

function GlobalRow({
  global,
  runValue,
  dragging,
  dropEdge,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  global: GlobalVar
  runValue: GlobalVar['value'] | undefined
  dragging: boolean
  dropEdge: 'before' | 'after' | null
  onDragStart: () => void
  onDragOver: (after: boolean) => void
  onDrop: (after: boolean) => void
  onDragEnd: () => void
}) {
  const app = useApp()
  // Only the grip starts a drag, so the text boxes keep normal text selection.
  const [armed, setArmed] = useState(false)
  // true when the pointer is over the lower half of this row (drop after it)
  const lowerHalf = (e: React.DragEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return e.clientY > r.top + r.height / 2
  }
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
    <div
      className={'globals-row' + (dragging ? ' dragging' : '') + (dropEdge ? ' drop-' + dropEdge : '')}
      draggable={armed}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', global.name)
        onDragStart()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        onDragOver(lowerHalf(e))
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDrop(lowerHalf(e))
      }}
      onDragEnd={() => {
        setArmed(false)
        onDragEnd()
      }}
    >
      <span
        className="drag-handle"
        title="Drag to reorder"
        onPointerDown={() => setArmed(true)}
        onPointerUp={() => setArmed(false)}
      >
        <GripVertical size={13} />
      </span>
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
