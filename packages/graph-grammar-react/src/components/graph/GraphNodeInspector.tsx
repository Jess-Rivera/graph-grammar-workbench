import { useEffect, useState } from 'react'
import { X, Plus } from 'lucide-react'
import type { GNode } from 'graph-grammar'
import type { GraphRenderer } from '../../graphRenderer.ts'
import { coerce } from '../../util.ts'
import { useAppEvent } from '../../AppContext.tsx'
import { labelColor } from '../../colors.ts'
import { ColorPicker } from '../ColorPicker.tsx'

interface Props {
  node: GNode
  renderer: GraphRenderer
  onClose: () => void
  /** Show the node's label and props as text, with nothing to edit (the Populate tab). */
  readOnly?: boolean
}

const valueText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

/** Floating inspector for a selected host node (overlay on the canvas). */
export function GraphNodeInspector({ node, renderer, onClose, readOnly }: Props) {
  const app = useAppEvent('settings')
  const [label, setLabel] = useState(node.label)
  const [, bump] = useState(0)
  const [newKey, setNewKey] = useState('')
  const [newVal, setNewVal] = useState('')

  useEffect(() => setLabel(node.label), [node])

  if (readOnly) {
    return (
      <div className="node-inspector">
        <div className="ni-title">Node</div>
        <div className="pred-row">
          <span className="prop-key">label</span>
          <code className="ni-readonly">{node.label}</code>
        </div>
        <div className="pred-row">
          <span className="prop-key">id</span>
          <code className="ni-readonly">{node.id}</code>
        </div>
        <div className="ni-props">
          {Object.entries(node.props)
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
      <div className="ni-title">Node</div>
      <label className="field">
        <span className="field-label">Label</span>
        <input
          value={label}
          onChange={(e) => {
            setLabel(e.target.value)
            renderer.relabelNode(node, e.target.value)
          }}
        />
      </label>
      <div className="field inline ni-colour">
        <span className="field-label">Colour</span>
        <ColorPicker
          className="ni-swatch"
          value={labelColor(node.label, app.settings.labelColors)}
          title={`Colour of every “${node.label}” node (HSV or hex)`}
          onChange={(hex) => app.setSettings({ labelColors: { ...app.settings.labelColors, [node.label]: hex } })}
        />
        <code className="ni-hex">{labelColor(node.label, app.settings.labelColors)}</code>
      </div>
      <div className="ni-props">
        {Object.entries(node.props)
          .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
          .map(([k, v]) => (
            <div className="pred-row" key={k}>
              <span className="prop-key">{k}</span>
              <input
                className="pred-val"
                defaultValue={String(v ?? '')}
                onChange={(e) => {
                  node.props[k] = coerce(e.target.value)
                  renderer.notifyPropsChanged()
                }}
              />
              <button
                className="icon-btn"
                onClick={() => {
                  delete node.props[k]
                  renderer.notifyPropsChanged()
                  bump((x) => x + 1)
                }}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        <div className="pred-row">
          <input className="pred-key" placeholder="key" value={newKey} onChange={(e) => setNewKey(e.target.value)} />
          <input className="pred-val" placeholder="value" value={newVal} onChange={(e) => setNewVal(e.target.value)} />
          <button
            className="icon-btn"
            onClick={() => {
              if (newKey.trim()) {
                node.props[newKey.trim()] = coerce(newVal)
                setNewKey('')
                setNewVal('')
                renderer.notifyPropsChanged()
                bump((x) => x + 1)
              }
            }}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>
      <button
        className="danger small"
        onClick={() => {
          renderer.deleteNode(node)
          onClose()
        }}
      >
        Delete node
      </button>
    </div>
  )
}
