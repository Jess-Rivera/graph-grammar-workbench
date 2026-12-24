import { useState } from 'react'
import { Dices, Play, RotateCcw } from 'lucide-react'
import type { Graph } from 'graph-grammar'
import { AppState } from '../../state.ts'
import { useApp } from '../../AppContext.tsx'
import { runGenerate, type ConsoleEntry, type PopulateIO } from '../../populate.ts'
import { ScriptWorkspace } from './ScriptWorkspace.tsx'

/** Seeds from New map run from 1 to this, short enough to read and retype. */
const MAX_SEED = 999999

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

/**
 * The Generate tab. Runs the user's generate.js (read through `io` on every
 * Run) on an empty graph and shows the map it makes. Run repeats the seed; New
 * map picks another one.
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

  const run = async (withSeed: number) => {
    if (running) return
    setRunning(true)
    try {
      const source = await io.load().catch(() => null)
      if (!source) {
        const message = 'Error: working/generate.js could not be read'
        setEntries((es) => [...es, { kind: 'run', at: Date.now() }, { kind: 'error', message, frames: [] }])
        return
      }
      const res = await runGenerate(source, withSeed)
      setEntries((es) => [...es, ...res.entries])
      const wasEmpty = app.engine.graph.nodes.length === 0
      app.engine.reset(res.graph ?? { nodes: [], edges: [] })
      app.heat = res.heat ?? null
      app.emit('graph', 'heat')
      // Keep the view between runs; frame the map only when the canvas was blank.
      if (wasEmpty && res.graph) app.emit('recenter')
      onGenerated(res.graph && { graph: res.graph, seed: withSeed })
      if (res.graph) io.save?.({ ...res.graph, globals: {}, seed: withSeed })
    } finally {
      setRunning(false)
    }
  }

  /** Blank the canvas. The seed and the console stay. */
  const reset = () => {
    app.engine.reset({ nodes: [], edges: [] })
    app.heat = null
    app.emit('graph', 'heat')
    onGenerated(null)
  }

  const newMap = () => {
    const next = 1 + Math.floor(Math.random() * MAX_SEED)
    setSeed(next)
    run(next)
  }

  return (
    <ScriptWorkspace active={active} app={app} file="generate.js" entries={entries} onClear={() => setEntries([])}>
      <div className="pp-buttons">
        <button
          className="primary small"
          title="Run generate.js with this seed"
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
    </ScriptWorkspace>
  )
}
