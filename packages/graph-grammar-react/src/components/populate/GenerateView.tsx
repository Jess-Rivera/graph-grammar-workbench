import { useEffect, useState } from 'react'
import { Dices, Play, RotateCcw } from 'lucide-react'
import type { Graph } from 'graph-grammar'
import { AppState } from '../../state.ts'
import { useApp } from '../../AppContext.tsx'
import { runGenerate, type ConsoleEntry, type PopulateIO } from '../../populate.ts'
import type { MapLayer } from '../../mapLayers.ts'
import { ScriptWorkspace } from './ScriptWorkspace.tsx'

/** Seeds from New map run from 1 to this, short enough to read and retype. */
const MAX_SEED = 999999

/** Where the tab keeps the script it last ran, so a reload picks the same one. */
const FILE_KEY = 'gg.generateFile'

/** Where the tab keeps the names of the layers turned off, so they stay off across runs and reloads. */
const HIDDEN_LAYERS_KEY = 'gg.generateHiddenLayers'

/** Where the tab keeps whether the grid dots show. Its own key, so a script layer can use any name. */
const GRID_DOTS_KEY = 'gg.generateGridDots'

/** The script name used when the io has no files() to pick from. */
const DEFAULT_FILE = 'generate.js'

/** A finished map from the Generate tab, and the seed that made it. */
export interface Generated {
  graph: Graph
  seed: number
}

interface GenerateViewProps {
  io: PopulateIO
  active: boolean
  /** Called after each run: the new map, or null when the run failed. */
  onGenerated: (result: Generated | null) => void
}

/** The last script picked, or '' when none is kept (or storage is blocked). */
const storedFile = () => {
  try {
    return localStorage.getItem(FILE_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Keep the picked script for the next load. Best effort. */
const storeFile = (file: string) => {
  try {
    localStorage.setItem(FILE_KEY, file)
  } catch {
    /* storage blocked: the pick lasts this session only */
  }
}

/** The layer names turned off last time. A new layer name starts on. */
const storedHidden = (): Set<string> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(HIDDEN_LAYERS_KEY) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

/** Whether the grid dots showed last time. On unless turned off. */
const storedGridDots = () => {
  try {
    return localStorage.getItem(GRID_DOTS_KEY) !== 'off'
  } catch {
    return true
  }
}

/** Keep the layer names turned off for the next load. Best effort. */
const storeHidden = (hidden: Set<string>) => {
  try {
    localStorage.setItem(HIDDEN_LAYERS_KEY, JSON.stringify([...hidden]))
  } catch {
    /* storage blocked: the choice lasts this session only */
  }
}

/**
 * The Generate tab. Runs the picked generate script (read through `io` on every
 * Run) on an empty graph and shows the map it makes. Run repeats the seed; New
 * map picks another one. When `io` lists files, a Script list picks which one.
 * The layers the script sends with showLayer() list under Seed, one checkbox each.
 */
export function GenerateView({ io, active, onGenerated }: GenerateViewProps) {
  const main = useApp()
  const [app] = useState(
    () =>
      new AppState(
        { ...structuredClone(main.grammar), rules: [], start: { nodes: [], edges: [] } },
        { persist: false },
      ),
  )
  const [entries, setEntries] = useState<ConsoleEntry[]>([])
  const [running, setRunning] = useState(false)
  const [seed, setSeed] = useState(1)
  const [files, setFiles] = useState<string[]>([])
  const [file, setFile] = useState(() => (io.files ? storedFile() : DEFAULT_FILE))
  const [layers, setLayers] = useState<MapLayer[]>([])
  const [hidden, setHidden] = useState(storedHidden)
  const [gridDots, setGridDots] = useState(storedGridDots)

  const toggleGridDots = (on: boolean) => {
    setGridDots(on)
    try {
      localStorage.setItem(GRID_DOTS_KEY, on ? 'on' : 'off')
    } catch {
      /* storage blocked: the choice lasts this session only */
    }
  }

  const toggleLayer = (name: string, on: boolean) => {
    const next = new Set(hidden)
    if (on) next.delete(name)
    else next.add(name)
    setHidden(next)
    storeHidden(next)
  }

  const choose = (next: string) => {
    setFile(next)
    storeFile(next)
  }

  /** Re-read the script list. A picked file that is gone falls back to the first one. */
  const refreshFiles = async () => {
    if (!io.files) return
    const list = await io.files().catch(() => [] as string[])
    setFiles(list)
    setFile((current) => (list.includes(current) ? current : (list[0] ?? '')))
  }

  // Read the list once the tab mounts; the Script list re-reads it on focus.
  useEffect(() => {
    refreshFiles()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [io])

  const run = async (withSeed: number) => {
    if (running) return
    setRunning(true)
    try {
      const source = file ? await io.load(io.files ? file : undefined).catch(() => null) : null
      if (!source) {
        const message = file
          ? `Error: working/${file} could not be read`
          : 'Error: there is no working/generate_*.js file to run'
        setEntries((es) => [...es, { kind: 'run', at: Date.now() }, { kind: 'error', message, frames: [] }])
        return
      }
      const res = await runGenerate(source, withSeed, file)
      setEntries((es) => [...es, ...res.entries])
      const wasEmpty = app.engine.graph.nodes.length === 0
      app.engine.reset(res.graph ?? { nodes: [], edges: [] })
      setLayers(res.layers ?? [])
      app.emit('graph')
      // Keep the view between runs; frame the map only when the canvas was blank.
      if (wasEmpty && res.graph) app.emit('recenter')
      onGenerated(res.graph && { graph: res.graph, seed: withSeed })
      if (res.graph) io.save?.({ ...res.graph, globals: {}, seed: withSeed, file })
    } finally {
      setRunning(false)
    }
  }

  /** Blank the canvas. The seed and the console stay. */
  const reset = () => {
    app.engine.reset({ nodes: [], edges: [] })
    setLayers([])
    app.emit('graph')
    onGenerated(null)
  }

  const newMap = () => {
    const next = 1 + Math.floor(Math.random() * MAX_SEED)
    setSeed(next)
    run(next)
  }

  return (
    <ScriptWorkspace
      active={active}
      app={app}
      file={file || DEFAULT_FILE}
      layers={layers.filter((l) => !hidden.has(l.name))}
      gridDots={gridDots}
      entries={entries}
      onClear={() => setEntries([])}
    >
      <div className="pp-buttons">
        <button
          className="primary small"
          title={`Run ${file || 'the generate script'} with this seed`}
          onClick={() => run(seed)}
          disabled={running}
        >
          <Play size={13} /> Run
        </button>
        <button className="small" title="Pick a new seed and run" onClick={newMap} disabled={running}>
          <Dices size={13} /> New map
        </button>
        <button className="small" title="Clear the map and keep the seed" onClick={reset} disabled={running}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>
      {io.files && (
        <label className="field">
          <span className="field-label">Script</span>
          <select
            value={file}
            title="Which working/generate_*.js file Run uses"
            onFocus={() => refreshFiles()}
            onChange={(e) => choose(e.target.value)}
            disabled={running}
          >
            {files.length === 0 && <option value="">no generate_*.js in working/</option>}
            {files.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span className="field-label">Seed</span>
        <input
          type="number"
          min={0}
          step={1}
          value={seed}
          onChange={(e) => setSeed(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
        />
      </label>
      <div className="field">
        <span className="field-label">Layers</span>
        <label className="field inline map-layer" title="A dot at every whole map unit, as a ruler">
          <input type="checkbox" checked={gridDots} onChange={(e) => toggleGridDots(e.target.checked)} />
          <span>
            grid dots <span className="muted">(ruler)</span>
          </span>
        </label>
        {layers.map((l) => (
          <label key={l.name} className="field inline map-layer" title={`A ${l.kind} layer from showLayer()`}>
            <input
              type="checkbox"
              checked={!hidden.has(l.name)}
              onChange={(e) => toggleLayer(l.name, e.target.checked)}
            />
            <span>
              {l.name} <span className="muted">({l.kind})</span>
            </span>
          </label>
        ))}
      </div>
    </ScriptWorkspace>
  )
}
