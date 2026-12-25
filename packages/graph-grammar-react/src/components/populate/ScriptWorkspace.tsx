import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import type { AppState } from '../../state.ts'
import { AppProvider } from '../../AppContext.tsx'
import type { NodeStyleResolver } from '../../nodeStyle.ts'
import { labelColor } from '../../colors.ts'
import type { ConsoleEntry } from '../../populate.ts'
import type { MapLayer } from '../../mapLayers.ts'
import { GraphCanvas } from '../graph/GraphCanvas.tsx'
import { MapCanvas, type NodeSelector } from './MapCanvas.tsx'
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

const valueKey = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

interface ScriptWorkspaceProps {
  active: boolean
  /** The scratch state whose graph is on the canvas, or null to show `empty`. */
  app: AppState | null
  /** Changes when `app` does, so each import gets a fresh canvas with nothing selected. */
  appKey?: number
  /** Shown in place of the canvas while there is no app. */
  empty?: ReactNode
  /** The script's file name, for the console. */
  file: string
  /** With layers (even none), the map shows on MapCanvas with these drawn under it; without, on GraphCanvas. */
  layers?: MapLayer[]
  /** MapCanvas only: draw the grid dots. Default on. */
  gridDots?: boolean
  entries: ConsoleEntry[]
  onClear: () => void
  /** The run buttons, at the top of the pane. */
  children: ReactNode
}

/**
 * What the Populate and Generate tabs share: a read-only canvas on the left,
 * and beside it the run buttons, colour-by-prop, an Inspector over a Console,
 * and the map's story.
 */
export function ScriptWorkspace({
  active,
  app,
  appKey,
  empty,
  file,
  layers,
  gridDots,
  entries,
  onClear,
  children,
}: ScriptWorkspaceProps) {
  const [colourKey, setColourKey] = useState('')
  const [paneW, setPaneW] = useState<number | null>(null)
  /** Inspector height (px) once dragged; null keeps an even split. bodyH is the room both halves share. */
  const [splitH, setSplitH] = useState<number | null>(null)
  const [bodyH, setBodyH] = useState(0)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [inspectorHost, setInspectorHost] = useState<HTMLDivElement | null>(null)
  const rendererRef = useRef<NodeSelector | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [, redraw] = useReducer((x: number) => x + 1, 0)

  const propListId = useId()

  // Re-read the story and the prop keys when the graph changes.
  useEffect(() => app?.on('graph', redraw), [app])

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

  const showNode = (id: string) => {
    rendererRef.current?.selectNodeById(id)
  }

  const nodeStyle = useMemo<NodeStyleResolver | undefined>(() => {
    const key = colourKey.trim()
    if (!key) return undefined
    return (n) =>
      key in n.props ? { fill: labelColor(valueKey(n.props[key])) } : { fill: MISSING_FILL, opacity: MISSING_OPACITY }
  }, [colourKey])

  const nodes = app?.engine.graph.nodes ?? []
  const propKeys = [...new Set(nodes.flatMap((n) => Object.keys(n.props)))].sort()
  const story = nodes.find((n) => 'story' in n.props)?.props.story

  return (
    <div className="populate" ref={rootRef} style={{ display: active ? 'flex' : 'none' }}>
      <div className="populate-canvas">
        {app && layers ? (
          <MapCanvas
            app={app}
            active={active}
            layers={layers}
            gridDots={gridDots}
            nodeStyle={nodeStyle}
            inspectorHost={inspectorHost}
            onSelector={(s) => (rendererRef.current = s)}
          />
        ) : app ? (
          <AppProvider key={appKey} app={app}>
            <GraphCanvas
              readOnly
              active={active}
              nodeStyle={nodeStyle}
              inspectorHost={inspectorHost}
              onRenderer={(r) => (rendererRef.current = r)}
            />
          </AppProvider>
        ) : (
          <div className="populate-empty muted">{empty}</div>
        )}
      </div>
      <ResizeHandle value={paneW ?? PANE_MIN} min={PANE_MIN} max={PANE_MAX} onChange={setPaneW} reverse />
      <aside className="populate-pane" style={{ width: paneW ?? PANE_MIN }}>
        <div className="pp-controls">
          {children}
          <label className="field">
            <span className="field-label">Colour by prop</span>
            <input
              list={propListId}
              placeholder="e.g. role"
              value={colourKey}
              onChange={(e) => setColourKey(e.target.value)}
            />
            <datalist id={propListId}>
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
          <PopulateConsole entries={entries} file={file} onNode={showNode} onClear={onClear} />
        </div>
        <div className="pp-story">
          Story: <strong>{story === undefined ? 'none' : valueKey(story)}</strong>
        </div>
      </aside>
    </div>
  )
}
