import { useEffect, useReducer, useState } from 'react'
import { X } from 'lucide-react'
import { useAppEvent } from '../../AppContext.tsx'
import { ensureLayout, hostLabels, syncMorphism, nodesOf, edgesOf, panelGeom, viewSize, type Sel } from './model.ts'
import { EditorToolbar } from './EditorToolbar.tsx'
import { EditorCanvas } from './EditorCanvas.tsx'
import { Inspector } from './Inspector.tsx'
import { RuleHeader } from './RuleHeader.tsx'
import { NodeHighlightContext } from './nodeHighlight.ts'

const INSPECTOR_WIDTH_KEY = 'gg.inspectorWidth'
const INSPECTOR_MIN_WIDTH = 240
const clampInspectorWidth = (w: number) =>
  Math.round(Math.max(INSPECTOR_MIN_WIDTH, Math.min(window.innerWidth * 0.9, w)))

/**
 * The rule authoring view. Composes a toolbar, the dual-panel SVG canvas, and a
 * context-sensitive inspector. The editor owns its transient UI state (brush,
 * new-edge direction, selection); structural edits are committed back to the
 * grammar via app.touchRules() so the other views (match preview, badges) update.
 */
export function RuleEditor() {
  // re-render when the active rule changes (selection / add / remove)
  const app = useAppEvent('selectRule')
  const rule = app.activeRule
  // Default the new-node brush to a real label from the example graph.
  const [brush, setBrush] = useState(() => hostLabels(app)[0] ?? 'A')
  // Map rules use undirected links, so new edges start undirected.
  const [newEdgeDirected, setNewEdgeDirected] = useState(false)
  const [sel, setSel] = useState<Sel>(null)
  // the rule-level inspector (Set globals), shown while nothing is selected
  const [ruleInspector, setRuleInspector] = useState(false)
  useEffect(() => {
    if (sel) setRuleInspector(false)
  }, [sel])
  // bump to re-render after a structural edit (positions, labels, topology)
  const [, commitTick] = useReducer((x: number) => x + 1, 0)
  // the node an inspector control points at (hover / focus), highlighted on the canvas
  const [highlightId, setHighlightId] = useState<string | null>(null)
  // inspector width: null = fit the content (the default); a number = the width
  // dragged from its inner edge, kept across sessions. Double-click the edge to go back to fit.
  const [inspectorWidth, setInspectorWidth] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem(INSPECTOR_WIDTH_KEY))
    return saved > 0 ? clampInspectorWidth(saved) : null
  })
  useEffect(() => {
    if (inspectorWidth === null) localStorage.removeItem(INSPECTOR_WIDTH_KEY)
    else localStorage.setItem(INSPECTOR_WIDTH_KEY, String(inspectorWidth))
  }, [inspectorWidth])

  if (!rule) {
    return (
      <div className="rule-editor">
        <div className="empty-hint">No rule selected. Create one with “+ New rule”.</div>
      </div>
    )
  }

  ensureLayout(rule)

  const commit = () => {
    app.touchRules()
    commitTick()
  }

  const deleteSelection = () => {
    if (!sel) return
    if (sel.kind === 'node') {
      const arr = nodesOf(rule, sel.panel)
      const i = arr.findIndex((n) => n.id === sel.id)
      if (i >= 0) arr.splice(i, 1)
      const edges = edgesOf(rule, sel.panel)
      for (let k = edges.length - 1; k >= 0; k--) {
        if (edges[k].source === sel.id || edges[k].target === sel.id) edges.splice(k, 1)
      }
      if (sel.panel === 'lhs') for (const n of rule.rhs.nodes) if (n.mapFrom === sel.id) n.mapFrom = null
      syncMorphism(rule)
    } else if (sel.kind === 'edge') {
      const edges = edgesOf(rule, sel.panel)
      const i = edges.findIndex((e) => e.id === sel.id)
      if (i >= 0) edges.splice(i, 1)
    } else if (sel.kind === 'map') {
      const n = rule.rhs.nodes.find((x) => x.id === sel.rhsNodeId)
      if (n) n.mapFrom = null
      syncMorphism(rule)
    }
    setSel(null)
    commit()
  }

  // Dock the inspector opposite the panel being edited: a panel on the left half
  // gets a right-docked inspector and vice-versa (so it never covers your work).
  const dockSide =
    sel && sel.kind !== 'map'
      ? panelGeom(sel.panel).x0 + panelGeom(sel.panel).w / 2 >= viewSize(rule).w / 2
        ? 'left'
        : 'right'
      : 'left'

  // Drag the inspector's inner edge (the one facing the canvas) to resize it.
  const startInspectorResize = (e: React.PointerEvent) => {
    e.preventDefault()
    const startX = e.clientX
    // when fitting the content, start the drag from the width it has on screen now
    const panel = (e.currentTarget as HTMLElement).parentElement
    const startWidth = inspectorWidth ?? panel?.getBoundingClientRect().width ?? 290
    const direction = dockSide === 'left' ? 1 : -1
    const move = (ev: PointerEvent) =>
      setInspectorWidth(clampInspectorWidth(startWidth + direction * (ev.clientX - startX)))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <NodeHighlightContext.Provider value={{ id: highlightId, set: setHighlightId }}>
      <div className="rule-editor">
        <RuleHeader key={rule.id} rule={rule} />
        <EditorToolbar
          rule={rule}
          brush={brush}
          setBrush={setBrush}
          newEdgeDirected={newEdgeDirected}
          setNewEdgeDirected={setNewEdgeDirected}
        />
        <div className="editor-body">
          <EditorCanvas
            rule={rule}
            sel={sel}
            setSel={setSel}
            brush={brush}
            newEdgeDirected={newEdgeDirected}
            commit={commit}
            onDelete={deleteSelection}
            cornerExtra={
              !sel &&
              !ruleInspector && (
                <button
                  className="ec-add-nac"
                  title="Globals this rule writes when it fires"
                  onClick={() => setRuleInspector(true)}
                >
                  ◆ Set globals{rule.setGlobals ? ` (${Object.keys(rule.setGlobals).length})` : ''}
                </button>
              )
            }
          />
          {(sel || ruleInspector) && (
            // Dock the inspector on the OPPOSITE side of the element being edited so
            // it doesn't cover (and block clicks on) the panel you're working in.
            <div
              className={'editor-inspector ' + dockSide}
              style={{ width: inspectorWidth ?? 'max-content', minWidth: INSPECTOR_MIN_WIDTH }}
            >
              <div
                className="ei-resize"
                title="Drag to resize. Double-click to fit the content."
                onPointerDown={startInspectorResize}
                onDoubleClick={() => setInspectorWidth(null)}
              />
              <button
                className="ei-close icon-btn"
                title="Close (deselect)"
                onClick={() => {
                  setSel(null)
                  setRuleInspector(false)
                }}
              >
                <X size={15} />
              </button>
              <Inspector
                key={
                  !sel
                    ? 'rule'
                    : sel.kind === 'map'
                      ? 'map-' + sel.rhsNodeId
                      : sel.kind + '-' + sel.panel + '-' + sel.id
                }
                rule={rule}
                sel={sel}
                commit={commit}
                onDelete={deleteSelection}
              />
            </div>
          )}
        </div>
      </div>
    </NodeHighlightContext.Provider>
  )
}
