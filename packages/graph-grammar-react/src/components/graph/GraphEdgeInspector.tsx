import { useEffect, useState } from 'react'
import { ArrowRight, Minus } from 'lucide-react'
import type { GEdge } from 'graph-grammar'
import type { GraphRenderer } from '../../graphRenderer.ts'

interface Props {
  edge: GEdge
  renderer: GraphRenderer
  onClose: () => void
  /** Show the link's label, direction and props as text, with nothing to edit (the Populate tab). */
  readOnly?: boolean
}

const valueText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

/** Floating inspector for a selected host edge (overlay on the canvas). */
export function GraphEdgeInspector({ edge, renderer, onClose, readOnly }: Props) {
  const [label, setLabel] = useState(edge.label)
  useEffect(() => setLabel(edge.label), [edge])

  if (readOnly) {
    return (
      <div className="node-inspector">
        <div className="ni-title">Edge</div>
        <div className="pred-row">
          <span className="prop-key">label</span>
          <code className="ni-readonly">{edge.label || '(none)'}</code>
        </div>
        <div className="pred-row">
          <span className="prop-key">direction</span>
          <code className="ni-readonly">{edge.directed ? 'directed' : 'undirected'}</code>
        </div>
        <div className="ni-props">
          {Object.entries(edge.props ?? {})
            .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
            .map(([k, v]) => (
              <div className="pred-row" key={k}>
                <span className="prop-key">{k}</span>
                <code className="ni-readonly">{valueText(v)}</code>
              </div>
            ))}
        </div>
      </div>
    )
  }

  return (
    <div className="node-inspector">
      <div className="ni-title">Edge</div>
      <label className="field">
        <span className="field-label">Label (blank = none)</span>
        <input
          value={label}
          onChange={(e) => {
            setLabel(e.target.value)
            renderer.relabelEdge(edge, e.target.value)
          }}
        />
      </label>
      <label className="field">
        <span className="field-label">Direction</span>
        <div className="segmented">
          <button
            className={'seg' + (edge.directed ? ' active' : '')}
            onClick={() => renderer.setEdgeDirected(edge, true)}
          >
            <ArrowRight size={13} /> Directed
          </button>
          <button
            className={'seg' + (!edge.directed ? ' active' : '')}
            onClick={() => renderer.setEdgeDirected(edge, false)}
          >
            <Minus size={13} /> Undirected
          </button>
        </div>
      </label>
      <button
        className="danger small"
        onClick={() => {
          renderer.deleteEdge(edge)
          onClose()
        }}
      >
        Delete edge
      </button>
    </div>
  )
}
