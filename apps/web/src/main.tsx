import './index.css'
import 'graph-grammar-react/styles.css'
import { createRoot } from 'react-dom/client'
import { AppState, Workbench, type NodeStyleResolver, type PopulateIO } from 'graph-grammar-react'
import { initAnalytics } from './analytics'

initAnalytics()

// A custom node renderer , the headline showcase of how customisable the React
// front end is, and proof that one resolver can serve several domains. Nodes
// whose label/props don't match any case fall through to the default look.
const nodeStyle: NodeStyleResolver = (node) => {
  // "Infection Spread": tell susceptible / infected / recovered people apart.
  if (node.label === 'person') {
    switch (node.props.state) {
      case 'I': // actively infected , large red diamond with an alert ring
        return {
          shape: 'diamond',
          radius: 16,
          fill: '#fa5252',
          stroke: '#fff0f0',
          ring: '#ff8787',
          glyph: '!',
          textColor: '#fff',
        }
      case 'R': // recovered / immune , green circle with a check
        return { shape: 'circle', radius: 11, fill: '#2f9e44', stroke: '#d3f9d8', glyph: '✓', textColor: '#fff' }
      default: // susceptible , small muted circle
        return { shape: 'circle', radius: 8, fill: '#495057', stroke: '#868e96', text: null }
    }
  }

  // "Planner: Bake a Cake": make the goal state obvious , amber "?" while the
  // plan is open, green "✓" once a cake has been achieved , and let the Cake pop.
  if (node.label === 'Goal') {
    return node.props.status === 'achieved'
      ? {
          shape: 'circle',
          radius: 14,
          fill: '#2f9e44',
          stroke: '#d3f9d8',
          ring: '#b2f2bb',
          glyph: '✓',
          textColor: '#fff',
        }
      : { shape: 'square', radius: 13, fill: '#f08c00', stroke: '#ffe8cc', glyph: '?', textColor: '#fff' }
  }
  if (node.label === 'Cake') {
    return { shape: 'hexagon', radius: 16, fill: '#f783ac', stroke: '#fff0f6', ring: '#fcc2d7', textColor: '#fff' }
  }

  // "Fallout: Quest Chains": make the chain structure legible , the giver, the
  // mandatory spine, optional side-steps, success/failure terminals, and the
  // walkthrough token.
  switch (node.label) {
    case 'Quest': // the quest giver / chain head
      return { shape: 'square', radius: 15, fill: '#f08c00', stroke: '#ffe8cc', glyph: '☢', textColor: '#fff' }
    case 'Stage': // a mandatory step on the spine (dim once visited)
      return {
        shape: 'circle',
        radius: 12,
        fill: node.props.visited ? '#3b5bdb' : '#4263eb',
        stroke: '#dbe4ff',
        textColor: '#fff',
        opacity: node.props.visited ? 0.6 : 1,
      }
    case 'Optional': // an optional side-step
      return {
        shape: 'circle',
        radius: 10,
        fill: '#7048e8',
        stroke: '#d0bfff',
        textColor: '#fff',
        opacity: node.props.visited ? 0.55 : 0.85,
      }
    case 'End': // success terminal (ring once reached)
      return {
        shape: 'circle',
        radius: 14,
        fill: '#2f9e44',
        stroke: '#d3f9d8',
        ring: node.props.reached ? '#b2f2bb' : undefined,
        glyph: '✓',
        textColor: '#fff',
      }
    case 'Fail': // failure terminal
      return {
        shape: 'diamond',
        radius: 14,
        fill: '#e03131',
        stroke: '#ffe3e3',
        ring: node.props.reached ? '#ffc9c9' : undefined,
        glyph: '✕',
        textColor: '#fff',
      }
    case 'Token': // the playthrough cursor
      return { shape: 'circle', radius: 7, fill: '#f783ac', stroke: '#fff0f6', text: null }
  }

  return undefined
}

// This app is a thin demo shell: it constructs the editor's controller and
// mounts the full <Workbench>. Everything embeddable lives in the
// `graph-grammar-react` package.
const root = document.getElementById('app')
if (root) {
  const app = new AppState()
  if (import.meta.env.DEV) mirrorToWorkingFolder(app)
  const populate = import.meta.env.DEV ? scriptFromWorkingFolder('populate', 'populated') : undefined
  const generate = import.meta.env.DEV
    ? { ...scriptFromWorkingFolder('generate', 'generated'), files: generateFilesInWorkingFolder }
    : undefined
  createRoot(root).render(
    <Workbench app={app} nodeStyle={nodeStyle} examples populate={populate} generate={generate} />,
  )
}

/** Dev server only: a script tab reads working/<script>.js on each Run and sends
 *  each finished run to working/live.<result>.json (apps/web/vite.config.ts). With a
 *  file name, Run reads that file instead (the Generate tab's working/generate_*.js). */
function scriptFromWorkingFolder(script: string, result: string): PopulateIO {
  return {
    async load(file) {
      const query = file ? `?file=${encodeURIComponent(file)}` : ''
      const res = await fetch(`/__mirror/${script}${query}`, { cache: 'no-store' })
      if (!res.ok) return null
      const savedAt = Number(res.headers.get('X-Saved-At'))
      return { source: await res.text(), savedAt: savedAt > 0 ? savedAt : undefined }
    },
    save(graph) {
      fetch(`/__mirror/${result}`, { method: 'POST', body: JSON.stringify(graph, null, 2) }).catch(() => {
        /* dev server gone: the mirror is best effort */
      })
    },
  }
}

/** Dev server only: the working/generate_*.js files the Generate tab can pick. */
async function generateFilesInWorkingFolder(): Promise<string[]> {
  const res = await fetch('/__mirror/generate-files', { cache: 'no-store' })
  return res.ok ? ((await res.json()) as string[]) : []
}

/** Dev server only: send the grammar and the host graph to the live-mirror
 *  plugin (apps/web/vite.config.ts) shortly after each change. */
function mirrorToWorkingFolder(app: AppState) {
  const MIRROR_DELAY_MS = 400
  const debouncedPost = (path: string, read: () => unknown) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const send = () => {
      fetch(path, { method: 'POST', body: JSON.stringify(read(), null, 2) }).catch(() => {
        /* dev server gone: the mirror is best effort */
      })
    }
    return () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(send, MIRROR_DELAY_MS)
    }
  }
  const mirrorGrammar = debouncedPost('/__mirror/grammar', () => app.grammar)
  const mirrorGraph = debouncedPost('/__mirror/graph', () => ({ ...app.engine.graph, globals: app.engine.globals }))
  for (const event of ['grammar', 'rules', 'config', 'modules'] as const) app.on(event, mirrorGrammar)
  app.on('graph', mirrorGraph)
  mirrorGrammar()
  mirrorGraph()
}
