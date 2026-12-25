import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'

// Dev-only mirror: the workbench POSTs its grammar, host graph and last Generate and
// Populate results here on each change, and this writes them to working/live.*.json so
// tools outside the browser (an AI assistant, a diff) can read the live workspace. A GET
// of /__mirror/populate, or /__mirror/generate?file=generate_<name>.js, reads that tab's
// script from working/ for its Run, with the save time in the X-Saved-At header. A GET of
// /__mirror/generate-files lists the working/generate_*.js files the Generate tab can pick.
// `apply: 'serve'` keeps it out of production builds.
function liveMirror(): Plugin {
  const workingDir = fileURLToPath(new URL('../../working/', import.meta.url))
  const targets: Record<string, string> = {
    '/__mirror/grammar': 'live.grammar.json',
    '/__mirror/graph': 'live.graph.json',
    '/__mirror/generated': 'live.generated.json',
    '/__mirror/populated': 'live.populated.json',
  }
  const scripts: Record<string, string> = {
    '/__mirror/populate': 'populate.js',
  }
  /** A Generate script name: generate_<name>.js, with no path in it. */
  const isGenerateFile = (name: string) => /^generate_[\w-]+\.js$/.test(name)
  return {
    name: 'live-mirror',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [route, query = ''] = (req.url ?? '').split('?')
        if (req.method === 'GET' && route === '/__mirror/generate-files') {
          let files: string[] = []
          try {
            files = readdirSync(workingDir).filter(isGenerateFile).sort()
          } catch {
            /* no working folder: no scripts */
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(files))
          return
        }
        let script = req.method === 'GET' ? scripts[route] : undefined
        if (req.method === 'GET' && route === '/__mirror/generate') {
          const file = new URLSearchParams(query).get('file') ?? ''
          script = isGenerateFile(file) ? file : undefined
          if (!script) {
            res.statusCode = 404
            res.end()
            return
          }
        }
        if (script) {
          try {
            const path = workingDir + script
            res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
            res.setHeader('Cache-Control', 'no-store')
            res.setHeader('X-Saved-At', String(Math.round(statSync(path).mtimeMs)))
            res.end(readFileSync(path, 'utf8'))
          } catch {
            res.statusCode = 404
            res.end()
          }
          return
        }
        const fileName = req.method === 'POST' && req.url ? targets[req.url] : undefined
        if (!fileName) return next()
        let body = ''
        req.setEncoding('utf8')
        req.on('data', (chunk: string) => (body += chunk))
        req.on('end', () => {
          try {
            mkdirSync(workingDir, { recursive: true })
            writeFileSync(workingDir + fileName, body)
            res.statusCode = 204
          } catch {
            res.statusCode = 500
          }
          res.end()
        })
      })
    },
  }
}

// The demo app consumes the workspace packages directly from source during
// dev/build via these aliases , no pre-build of the library or editor is
// required. (The published artifacts are validated separately by each package's
// own `build` + `typecheck`.) Order matters: more specific ids first.
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const pkg = (p: string) => at(`../../packages/${p}`)

export default defineConfig({
  base: './',
  // Share the same public analytics variables as the Astro documentation app.
  envPrefix: ['VITE_', 'PUBLIC_'],
  plugins: [react(), liveMirror()],
  resolve: {
    alias: [
      { find: 'graph-grammar-react/styles.css', replacement: pkg('graph-grammar-react/styles.css') },
      { find: 'graph-grammar-react', replacement: pkg('graph-grammar-react/src/index.ts') },
      { find: 'graph-grammar/examples', replacement: pkg('graph-grammar/src/examples.ts') },
      { find: 'graph-grammar', replacement: pkg('graph-grammar/src/index.ts') },
    ],
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  server: {
    host: true,
    // Honour the PORT env var so external preview/launchers can pin the port.
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
  },
})
