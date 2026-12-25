import { useState, type ReactNode } from 'react'
import { Workflow, SquarePen, Sprout, Grid3x3 } from 'lucide-react'
import { EXAMPLES, type ExampleEntry } from 'graph-grammar/examples'
import type { AppState } from './state.ts'
import type { NodeStyleResolver } from './nodeStyle.ts'
import { AppProvider } from './AppContext.tsx'
import { ContextMenuProvider } from './components/ContextMenu.tsx'
import { Header } from './components/Header.tsx'
import { HistoryControls } from './components/HistoryControls.tsx'
import { ResizeHandle } from './components/ResizeHandle.tsx'
import { ControlPanel } from './components/controls/ControlPanel.tsx'
import { ModulesSidebar } from './components/controls/ModulesSidebar.tsx'
import { RuleList } from './components/rules/RuleList.tsx'
import { GraphCanvas } from './components/graph/GraphCanvas.tsx'
import { RuleEditor } from './components/editor/RuleEditor.tsx'
import { PopulateView } from './components/populate/PopulateView.tsx'
import { GenerateView, type Generated } from './components/populate/GenerateView.tsx'
import type { PopulateIO } from './populate.ts'

type Tab = 'graph' | 'editor' | 'generate' | 'populate'

// rail width bounds (px)
const RAIL_MIN = 190
const RAIL_MAX = 520

export interface WorkbenchProps {
  /** The controller. Construct with `new AppState()` and drive it from outside. */
  app: AppState
  /**
   * The top bar. `true` (default) renders the built-in branded header; `false`
   * hides it (handy when embedding under your own chrome); or pass your own
   * node to replace it.
   */
  header?: boolean | ReactNode
  /**
   * Custom per-node appearance for the host graph canvas. A function of the
   * node (its `label` + `props`) returning style overrides , e.g. to draw an
   * infected person as a red diamond. Omit for the default label-coloured circles.
   */
  nodeStyle?: NodeStyleResolver
  /**
   * Whether to include the bundled example grammars in the header's Examples
   * menu. `true`  uses the built-in library; `false` (default) drops the menu
   * (the editor with no bundled examples); or pass your own `ExampleEntry[]` to
   * offer a custom set.
   */
  examples?: boolean | ExampleEntry[]
  /**
   * Controlled view selection. Omit for normal interactive switching (the
   * default); pass `'graph'`, `'editor'`, `'generate'` or `'populate'` to drive the tab from outside ,
   * e.g. a scripted walkthrough that flips between the canvas and the rule
   * editor. While controlled, the header's switcher buttons have no effect.
   */
  view?: Tab
  /**
   * Turns on the Populate tab: where its script is read from on each Run, and
   * where a finished run goes. Omit to leave the tab out.
   */
  populate?: PopulateIO
  /** Turns on the Generate tab, the same way: a script that builds a map from nothing. */
  generate?: PopulateIO
}

/**
 * The complete graph-grammar editor as a single embeddable component.
 *
 * Layout: left rail = run controls, middle rail = rule list, right = the live
 * graph workbench / rule editor (the graph canvas is kept mounted so the
 * d3/canvas renderer survives view switches). Both rails are drag-resizable, and
 * the view switcher rides in the header to keep the canvas full-height.
 *
 * For finer-grained embedding, compose the building blocks directly
 * (`AppProvider` + `GraphCanvas` / `RuleEditor` / `RuleList` / `ControlPanel`).
 */
export function Workbench({
  app,
  header = true,
  nodeStyle,
  examples = false,
  view,
  populate,
  generate,
}: WorkbenchProps) {
  const [ownTab, setTab] = useState<Tab>('graph')
  // Bumped on each click of the Populate tab, which asks to import the graph again.
  const [askImport, setAskImport] = useState(0)
  // The Generate tab's last finished map, which Populate can import.
  const [generated, setGenerated] = useState<Generated | null>(null)
  // Controlled-or-uncontrolled: an explicit `view` prop wins over the local tab.
  const tab = view ?? ownTab
  const scriptTab = tab === 'populate' || tab === 'generate'
  const [leftW, setLeftW] = useState(290)
  const [midW, setMidW] = useState(270)

  // Resolve the examples choice to a concrete list: true → built-in library,
  // false → none, or a caller-supplied custom set.
  const exampleList: ExampleEntry[] = examples === true ? EXAMPLES : examples === false ? [] : examples

  // Undo/redo controls + the view switcher share the header's right slot.
  // HistoryControls is mounted once here (it also wires AppState ↔ history and
  // installs the global undo/redo shortcuts), so it sits in whichever slot is
  // visible , the built-in header, or the fallback tab-bar.
  const switcher = (
    <div className="header-tools">
      <HistoryControls />
      <div className="view-switch">
        <button className={'tab' + (tab === 'graph' ? ' active' : '')} onClick={() => setTab('graph')}>
          <Workflow size={15} /> Graph workbench
        </button>
        <button
          className={'tab' + (tab === 'editor' ? ' active' : '')}
          title="Select a rule on the left, then open the Rule editor"
          onClick={() => setTab('editor')}
        >
          <SquarePen size={15} /> Rule editor
        </button>
        {generate && (
          <button
            className={'tab' + (tab === 'generate' ? ' active' : '')}
            title="Build a map from nothing with a working/generate_*.js script"
            onClick={() => setTab('generate')}
          >
            <Grid3x3 size={15} /> Generate
          </button>
        )}
        {populate && (
          <button
            className={'tab' + (tab === 'populate' ? ' active' : '')}
            title="Import a graph and run populate.js on it"
            onClick={() => {
              setTab('populate')
              setAskImport((n) => n + 1)
            }}
          >
            <Sprout size={15} /> Populate
          </button>
        )}
      </div>
    </div>
  )

  return (
    <AppProvider app={app}>
      <ContextMenuProvider>
        <div className="gg-workbench">
          {header === true ? <Header right={switcher} examples={exampleList} /> : header === false ? null : header}
          {/* When the built-in header is replaced/hidden, keep the switcher reachable. */}
          {header !== true && <div className="tab-bar">{switcher}</div>}
          <div className="main">
            {/* The run controls aren't needed while authoring a rule , hide the
                rail on the editor tab to give the canvas more room (kept mounted
                so the Play timer survives view switches). */}
            <aside className="rail left" style={{ width: leftW, display: tab === 'graph' ? undefined : 'none' }}>
              <ControlPanel />
            </aside>
            <ResizeHandle value={leftW} min={RAIL_MIN} max={RAIL_MAX} onChange={setLeftW} hidden={tab !== 'graph'} />
            <aside className="rail mid" style={{ width: midW, display: scriptTab ? 'none' : undefined }}>
              {/* Loaded modules sit on top (collapsible) as the "what's composed
                  in" control, with the resulting rules below. */}
              <ModulesSidebar />
              <RuleList />
            </aside>
            <ResizeHandle value={midW} min={RAIL_MIN} max={RAIL_MAX} onChange={setMidW} hidden={scriptTab} />
            <section className="right">
              <div className="right-content">
                <div style={{ flex: 1, minWidth: 0, display: tab === 'graph' ? 'flex' : 'none' }}>
                  <GraphCanvas active={tab === 'graph'} nodeStyle={nodeStyle} />
                </div>
                {tab === 'editor' && <RuleEditor />}
                {generate && <GenerateView io={generate} active={tab === 'generate'} onGenerated={setGenerated} />}
                {populate && (
                  <PopulateView io={populate} active={tab === 'populate'} askTick={askImport} generated={generated} />
                )}
              </div>
            </section>
          </div>
        </div>
      </ContextMenuProvider>
    </AppProvider>
  )
}
