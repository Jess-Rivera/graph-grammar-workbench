import { useEffect, useReducer, useRef, useState } from 'react'
import { GripHorizontal, X } from 'lucide-react'
import { useAppEvent } from '../../AppContext.tsx'
import { ensureLayout, hostLabels, syncMorphism, nodesOf, edgesOf, panelGeom, viewSize, type Sel } from './model.ts'
import { EditorToolbar } from './EditorToolbar.tsx'
import { EditorCanvas } from './EditorCanvas.tsx'
import { Inspector } from './Inspector.tsx'
import { RuleHeader } from './RuleHeader.tsx'
import { NodeHighlightContext } from './nodeHighlight.ts'
import { convertRuleToText, ensureNames } from '../../ruleText.ts'
import { findLeftovers } from '../../leftovers.ts'

// The inspector floats over the canvas and docks opposite the panel being
// edited. Drag its top bar to move it out of the way for now: the next
// selection docks it again. Drag its corner to resize it; the size sticks
// across sessions. Double-click the bar to re-dock and fit the content.
const INSPECTOR_SIZE_KEY = 'gg.inspectorSize'
const INSPECTOR_MIN_WIDTH = 240
const INSPECTOR_MIN_HEIGHT = 120

type Box = { x: number; y: number }
type Size = { w: number; h: number | null }

function loadJson<T>(key: string, ok: (v: any) => boolean): T | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    return v && ok(v) ? (v as T) : null
  } catch {
    return null
  }
}
function saveJson(key: string, v: unknown) {
  if (v === null) localStorage.removeItem(key)
  else localStorage.setItem(key, JSON.stringify(v))
}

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
  // inspector position (null = auto-dock) and size (null = fit the content).
  // A dragged position only lasts until the next selection.
  const [inspectorPos, setInspectorPos] = useState<Box | null>(null)
  useEffect(() => {
    setInspectorPos(null)
  }, [sel, ruleInspector])
  const [inspectorSize, setInspectorSize] = useState<Size | null>(() => {
    const saved = loadJson<Size>(INSPECTOR_SIZE_KEY, (v) => v.w > 0)
    if (saved) return saved
    // carry over a width saved by the old edge-drag resize
    const oldWidth = Number(localStorage.getItem('gg.inspectorWidth'))
    return oldWidth > 0 ? { w: oldWidth, h: null } : null
  })
  // drop a position saved by the earlier version, which remembered it
  useEffect(() => localStorage.removeItem('gg.inspectorPos'), [])
  useEffect(() => {
    saveJson(INSPECTOR_SIZE_KEY, inspectorSize)
    localStorage.removeItem('gg.inspectorWidth')
  }, [inspectorSize])
  const inspectorRef = useRef<HTMLDivElement>(null)

  // Opening a rule names its nodes and moves its older panels (predicates,
  // relations, Set properties, Set globals) into the two text boxes, once.
  useEffect(() => {
    if (!rule) return
    const named = ensureNames(rule)
    const moved = convertRuleToText(rule)
    if (named || moved) app.touchRules(moved ? 'Move rule logic into the text boxes' : 'Name nodes')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rule?.id])

  if (!rule) {
    return (
      <div className="rule-editor">
        <div className="empty-hint">No rule selected. Create one with “+ New rule”.</div>
      </div>
    )
  }

  ensureLayout(rule)
  // New nodes and relabels get their names as you draw.
  ensureNames(rule)
  const leftovers = findLeftovers(rule)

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
      ? panelGeom(rule, sel.panel).x0 + panelGeom(rule, sel.panel).w / 2 >= viewSize(rule).w / 2
        ? 'left'
        : 'right'
      : 'left'

  /** Follow the pointer until it is released, calling `move` with how far it went. */
  const trackDrag = (e: React.PointerEvent, move: (dx: number, dy: number) => void) => {
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const onMove = (ev: PointerEvent) => move(ev.clientX - sx, ev.clientY - sy)
    const up = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', up)
  }

  // Drag the top bar to move the inspector, kept inside the editor area.
  const startInspectorMove = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const el = inspectorRef.current
    const body = el?.parentElement
    if (!el || !body) return
    const start = { x: el.offsetLeft, y: el.offsetTop }
    trackDrag(e, (dx, dy) => {
      const maxX = Math.max(0, body.clientWidth - 60)
      const maxY = Math.max(0, body.clientHeight - 30)
      setInspectorPos({
        x: Math.round(Math.max(0, Math.min(maxX, start.x + dx))),
        y: Math.round(Math.max(0, Math.min(maxY, start.y + dy))),
      })
    })
  }

  // Drag the bottom-right corner to resize it.
  const startInspectorResize = (e: React.PointerEvent) => {
    const el = inspectorRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    trackDrag(e, (dx, dy) =>
      setInspectorSize({
        w: Math.round(Math.max(INSPECTOR_MIN_WIDTH, r.width + dx)),
        h: Math.round(Math.max(INSPECTOR_MIN_HEIGHT, r.height + dy)),
      }),
    )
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
              !ruleInspector &&
              leftovers.length > 0 && (
                <button
                  className="ec-add-nac"
                  title="Parts of this rule the engine ignores"
                  onClick={() => setRuleInspector(true)}
                >
                  Leftovers ({leftovers.length})
                </button>
              )
            }
          />
          {(sel || ruleInspector) && (
            // Dock the inspector on the OPPOSITE side of the element being edited so
            // it doesn't cover (and block clicks on) the panel you're working in.
            <div
              ref={inspectorRef}
              className={'editor-inspector ' + (inspectorPos ? 'placed' : dockSide)}
              style={{
                ...(inspectorPos ? { left: inspectorPos.x, top: inspectorPos.y } : {}),
                width: inspectorSize?.w ?? 'max-content',
                height: inspectorSize?.h ?? undefined,
                minWidth: INSPECTOR_MIN_WIDTH,
              }}
            >
              <div
                className="ei-head"
                title="Drag to move. Double-click to dock it again and fit the content."
                onPointerDown={startInspectorMove}
                onDoubleClick={() => {
                  setInspectorPos(null)
                  setInspectorSize(null)
                }}
              >
                <GripHorizontal size={14} className="ei-grip" />
                <button
                  className="icon-btn"
                  title="Close (deselect)"
                  onClick={() => {
                    setSel(null)
                    setRuleInspector(false)
                  }}
                >
                  <X size={15} />
                </button>
              </div>
              <div className="ei-body">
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
              <div
                className="ei-resize"
                title="Drag to resize. Double-click the top bar to fit the content again."
                onPointerDown={startInspectorResize}
              />
            </div>
          )}
        </div>
      </div>
    </NodeHighlightContext.Provider>
  )
}
