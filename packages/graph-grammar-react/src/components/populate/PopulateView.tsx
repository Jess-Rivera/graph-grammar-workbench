import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { cloneGraph, type Graph, type Props } from 'graph-grammar'
import { AppState } from '../../state.ts'
import { AppProvider, useApp } from '../../AppContext.tsx'
import type { GraphRenderer } from '../../graphRenderer.ts'
import type { NodeStyleResolver } from '../../nodeStyle.ts'
import { labelColor } from '../../colors.ts'
import { runPopulate, type ConsoleEntry, type PopulateIO } from '../../populate.ts'
import { GraphCanvas } from '../graph/GraphCanvas.tsx'
import { Modal } from '../Modal.tsx'
import { ResizeHandle } from '../ResizeHandle.tsx'
import { PopulateConsole } from './PopulateConsole.tsx'

/** Right pane width: its share of the view at first, then its drag bounds (px). */
const PANE_SHARE = 0.25
const PANE_MIN = 220
const PANE_MAX = 900
/** Least height (px) either the Inspector or the Console keeps when the split is dragged. */
const SPLIT_MIN = 80
/** Fill for a node that lacks the colour-by prop (the wildcard grey), and its opacity. */
const MISSING_FILL = '#868e96'
const MISSING_OPACITY = 0.35

/** One imported graph: the base it keeps, and the scratch state that shows the working copy. */
interface Imported {
  id: number
  app: AppState
  base: Graph
  globals: Props
  writable: Set<string>
  seed: number
}

const valueKey = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

/**
 * The Populate tab. Imports the graph from the Graph workbench as a base, runs
 * the user's script (read through `io` on every Run) over a fresh copy of it,
 * and shows the result with an Inspector over a Console beside it.
 */
export function PopulateView({ io, active, askTick }: { io: PopulateIO; active: boolean; askTick: number }) {
  const main = useApp()
  const [asking, setAsking] = useState(false)
  const [imported, setImported] = useState<Imported | null>(null)
  const [entries, setEntries] = useState<ConsoleEntry[]>([])
  const [running, setRunning] = useState(false)
  const [colourKey, setColourKey] = useState('')
  const [paneW, setPaneW] = useState<number | null>(null)
  /** Inspector height (px) once dragged; null keeps an even split. bodyH is the room both halves share. */
  const [splitH, setSplitH] = useState<number | null>(null)
  const [bodyH, setBodyH] = useState(0)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [inspectorHost, setInspectorHost] = useState<HTMLDivElement | null>(null)
  const rendererRef = useRef<GraphRenderer | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [, redraw] = useReducer((x: number) => x + 1, 0)

  // Each click on the Populate tab asks to import.
  useEffect(() => {
    if (askTick > 0) setAsking(true)
  }, [askTick])

  // Re-read the story and the prop keys when the working copy changes.
  useEffect(() => imported?.app.on('graph', redraw), [imported])

  // Start the pane at a share of the view the first time the view has a width.
  useLayoutEffect(() => {
    const w = rootRef.current?.clientWidth ?? 0
    if (active && paneW === null && w > 0) setPaneW(Math.max(PANE_MIN, Math.min(PANE_MAX, Math.round(w * PANE_SHARE))))
  }, [active, paneW])

  // Track the height the Inspector and Console share, to bound the split drag.
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setBodyH(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const doImport = () => {
    const base = cloneGraph(main.engine.graph)
    const globals = { ...main.engine.globals }
    const writable = new Set(main.globals.filter((g) => g.writable).map((g) => g.name))
    const grammar = { ...structuredClone(main.grammar), rules: [], start: base }
    const app = new AppState(grammar, { persist: false })
    app.engine.reset(undefined, globals)
    setImported({ id: (imported?.id ?? 0) + 1, app, base, globals, writable, seed: main.grammar.config.seed })
    setAsking(false)
  }

  const resetCopy = useCallback(() => {
    if (!imported) return
    imported.app.engine.reset(undefined, imported.globals)
    imported.app.emit('graph')
  }, [imported])

  const run = async () => {
    if (!imported || running) return
    setRunning(true)
    try {
      const source = await io.load().catch(() => null)
      if (!source) {
        const message = 'Error: working/populate.js could not be read'
        setEntries((es) => [...es, { kind: 'run', at: Date.now() }, { kind: 'error', message, frames: [] }])
        resetCopy()
        return
      }
      const { base, globals, writable, seed } = imported
      const res = await runPopulate({ source, base, globals, writable, seed })
      setEntries((es) => [...es, ...res.entries])
      if (!res.graph) {
        resetCopy()
        return
      }
      imported.app.engine.reset(res.graph, res.globals)
      imported.app.emit('graph')
      io.save?.({ ...res.graph, globals: res.globals })
    } finally {
      setRunning(false)
    }
  }

  const showNode = (id: string) => {
    rendererRef.current?.selectNodeById(id)
  }

  const nodeStyle = useMemo<NodeStyleResolver | undefined>(() => {
    const key = colourKey.trim()
    if (!key) return undefined
    return (n) =>
      key in n.props ? { fill: labelColor(valueKey(n.props[key])) } : { fill: MISSING_FILL, opacity: MISSING_OPACITY }
  }, [colourKey])

  const nodes = imported?.app.engine.graph.nodes ?? []
  const propKeys = [...new Set(nodes.flatMap((n) => Object.keys(n.props)))].sort()
  const story = nodes.find((n) => 'story' in n.props)?.props.story

  return (
    <div className="populate" ref={rootRef} style={{ display: active ? 'flex' : 'none' }}>
      <div className="populate-canvas">
        {imported ? (
          <AppProvider key={imported.id} app={imported.app}>
            <GraphCanvas
              readOnly
              active={active}
              nodeStyle={nodeStyle}
              inspectorHost={inspectorHost}
              onRenderer={(r) => (rendererRef.current = r)}
            />
          </AppProvider>
        ) : (
          <div className="populate-empty muted">No graph imported. Click Populate to import the generated graph.</div>
        )}
      </div>
      <ResizeHandle value={paneW ?? PANE_MIN} min={PANE_MIN} max={PANE_MAX} onChange={setPaneW} reverse />
      <aside className="populate-pane" style={{ width: paneW ?? PANE_MIN }}>
        <div className="pp-controls">
          <div className="pp-buttons">
            <button className="primary small" onClick={run} disabled={!imported || running}>
              <Play size={13} /> Run
            </button>
            <button className="small" onClick={resetCopy} disabled={!imported || running}>
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <label className="field">
            <span className="field-label">Colour by prop</span>
            <input
              list="populate-prop-keys"
              placeholder="e.g. role"
              value={colourKey}
              onChange={(e) => setColourKey(e.target.value)}
            />
            <datalist id="populate-prop-keys">
              {propKeys.map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </label>
        </div>
        <div className="pp-body" ref={bodyRef}>
          <div
            ref={setInspectorHost}
            className="populate-inspector"
            style={
              splitH === null
                ? undefined
                : { flex: 'none', height: Math.min(splitH, Math.max(SPLIT_MIN, bodyH - SPLIT_MIN)) }
            }
          />
          <ResizeHandle
            horizontal
            value={splitH ?? bodyH / 2}
            min={SPLIT_MIN}
            max={Math.max(SPLIT_MIN, bodyH - SPLIT_MIN)}
            onChange={setSplitH}
          />
          <PopulateConsole entries={entries} onNode={showNode} onClear={() => setEntries([])} />
        </div>
        <div className="pp-story">
          Story: <strong>{story === undefined ? 'none' : valueKey(story)}</strong>
        </div>
      </aside>
      {asking && (
        <Modal
          title="Import generated graph?"
          onClose={() => setAsking(false)}
          footer={
            <>
              <button onClick={() => setAsking(false)}>Cancel</button>
              <button className="primary" onClick={doImport}>
                Import
              </button>
            </>
          }
        >
          <p>
            Copies the graph on the Graph workbench as the base for Populate.
            {imported && ' This replaces the graph Populate has now.'}
          </p>
        </Modal>
      )}
    </div>
  )
}
