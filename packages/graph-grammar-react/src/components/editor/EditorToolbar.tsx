import type { Rule } from 'graph-grammar'
import { ArrowRight, Minus } from 'lucide-react'
import { labelColor, textOn } from '../../colors.ts'
import { useAppEvent } from '../../AppContext.tsx'
import { ComboBox } from '../ComboBox.tsx'
import { hostLabels } from './model.ts'

interface Props {
  rule: Rule
  brush: string
  setBrush: (s: string) => void
  newEdgeDirected: boolean
  setNewEdgeDirected: (v: boolean) => void
}

export function EditorToolbar({ rule, brush, setBrush, newEdgeDirected, setNewEdgeDirected }: Props) {
  const app = useAppEvent('settings')
  // Quick-pick chips: labels from the example graph + this rule, so new nodes
  // are stamped with real labels rather than typed by hand.
  // every label used by any rule, not just this one (the toolbar is shared by all open rules)
  const set = new Set(hostLabels(app))
  for (const r of app.grammar.rules) {
    for (const n of r.lhs.nodes) set.add(n.label)
    for (const n of r.rhs.nodes) set.add(n.label)
    for (const nac of r.nac ?? []) for (const n of nac.nodes) set.add(n.label)
  }
  set.delete('')
  set.delete('*')
  const fromGraph = [...set].sort((a, b) => a.localeCompare(b))
  const labels = new Set<string>(fromGraph)
  labels.add(brush)

  return (
    <div className="editor-toolbar">
      <span className="tb-label">New-node label:</span>
      <ComboBox
        className="brush-input"
        value={brush}
        options={fromGraph}
        createLabel="Custom label…"
        placeholder="New label…"
        onChange={setBrush}
      />
      <div className="label-chips">
        {[...labels].filter(Boolean).map((lbl) => (
          <button
            key={lbl}
            className="chip"
            style={{ background: labelColor(lbl), color: textOn(labelColor(lbl)) }}
            onClick={() => setBrush(lbl)}
          >
            {lbl}
          </button>
        ))}
      </div>
      <button
        className="ghost small edge-dir-toggle"
        title="Direction for new connections (click to flip). Per-edge: select an edge or right-click it."
        onClick={() => setNewEdgeDirected(!newEdgeDirected)}
      >
        {newEdgeDirected ? (
          <>
            New edges: <ArrowRight size={13} /> directed
          </>
        ) : (
          <>
            New edges: <Minus size={13} /> undirected
          </>
        )}
      </button>
      <label
        className="snap-toggle"
        title="Nodes in the LHS, RHS and NAC panels snap to a grid as you drag or add them"
      >
        <input
          type="checkbox"
          checked={app.settings.snapToGrid}
          onChange={(e) => app.setSettings({ snapToGrid: e.target.checked })}
        />
        Snap to grid
      </label>
      <span className="tb-spacer" />
      <span className="tb-hint">
        Dbl-click: add · drag ● port: connect/map · Shift-drag bg: marquee · Ctrl-click: multi · Ctrl C/V: copy/paste ·
        “+ NAC”: forbidden pattern
      </span>
    </div>
  )
}
