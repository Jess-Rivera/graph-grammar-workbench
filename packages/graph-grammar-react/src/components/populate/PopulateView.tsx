import { useCallback, useEffect, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { cloneGraph, type Graph, type Props } from 'graph-grammar'
import { AppState } from '../../state.ts'
import { useApp } from '../../AppContext.tsx'
import { runPopulate, type ConsoleEntry, type PopulateIO } from '../../populate.ts'
import { Modal } from '../Modal.tsx'
import { ScriptWorkspace } from './ScriptWorkspace.tsx'
import type { Generated } from './GenerateView.tsx'

/** One imported graph: the base it keeps, and the scratch state that shows the working copy. */
interface Imported {
  id: number
  app: AppState
  base: Graph
  globals: Props
  writable: Set<string>
  seed: number
}

interface PopulateViewProps {
  io: PopulateIO
  active: boolean
  askTick: number
  /** The Generate tab's current map, offered as a second place to import from. */
  generated: Generated | null
}

/**
 * The Populate tab. Imports a graph from the Graph workbench or the Generate
 * tab as a base, runs the user's script (read through `io` on every Run) over a
 * fresh copy of it, and shows the result.
 */
export function PopulateView({ io, active, askTick, generated }: PopulateViewProps) {
  const main = useApp()
  const [asking, setAsking] = useState(false)
  const [imported, setImported] = useState<Imported | null>(null)
  const [entries, setEntries] = useState<ConsoleEntry[]>([])
  const [running, setRunning] = useState(false)

  // Each click on the Populate tab asks to import.
  useEffect(() => {
    if (askTick > 0) setAsking(true)
  }, [askTick])

  const importGraph = (from: Omit<Imported, 'id' | 'app'>) => {
    const grammar = { ...structuredClone(main.grammar), rules: [], start: from.base }
    const app = new AppState(grammar, { persist: false })
    app.engine.reset(undefined, from.globals)
    setImported({ ...from, id: (imported?.id ?? 0) + 1, app })
    setAsking(false)
  }

  const importFromWorkbench = () =>
    importGraph({
      base: cloneGraph(main.engine.graph),
      globals: { ...main.engine.globals },
      writable: new Set(main.globals.filter((g) => g.writable).map((g) => g.name)),
      seed: main.grammar.config.seed,
    })

  // A generated map has no globals of its own, so populate.js sees none.
  const importFromGenerate = (g: Generated) =>
    importGraph({ base: cloneGraph(g.graph), globals: {}, writable: new Set(), seed: g.seed })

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

  return (
    <>
      <ScriptWorkspace
        active={active}
        app={imported?.app ?? null}
        appKey={imported?.id}
        empty="No graph imported. Click Populate to import a graph."
        file="populate.js"
        entries={entries}
        onClear={() => setEntries([])}
      >
        <div className="pp-buttons">
          <button className="primary small" onClick={run} disabled={!imported || running}>
            <Play size={13} /> Run
          </button>
          <button className="small" onClick={resetCopy} disabled={!imported || running}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </ScriptWorkspace>
      {asking && (
        <Modal
          title="Import a graph?"
          onClose={() => setAsking(false)}
          footer={
            <>
              <button onClick={() => setAsking(false)}>Cancel</button>
              {generated && <button onClick={() => importFromGenerate(generated)}>From Generate</button>}
              <button className="primary" onClick={importFromWorkbench}>
                From Graph workbench
              </button>
            </>
          }
        >
          <p>
            Copies a graph as the base for Populate: the one on the Graph workbench
            {generated ? ', or the map on the Generate tab.' : '. Run the Generate tab to import from there too.'}
            {imported && ' This replaces the graph Populate has now.'}
          </p>
        </Modal>
      )}
    </>
  )
}
