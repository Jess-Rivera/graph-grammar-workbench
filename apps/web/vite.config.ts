import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'

// Dev-only mirror: the workbench POSTs its grammar, host graph and last Generate and
// Populate results here on each change, and this writes them to working/live.*.json so
// tools outside the browser (an AI assistant, a diff) can read the live workspace. A GET
// of /__mirror/generate or /__mirror/populate reads that tab's script from working/ for
// its Run, with the save time in the X-Saved-At header. `apply: 'serve'` keeps it out of
// production builds.
function liveMirror(): Plugin {
  const workingDir = fileURLToPath(new URL('../../working/', import.meta.url))
  const targets: Record<string, string> = {
    '/__mirror/grammar': 'live.grammar.json',
    '/__mirror/graph': 'live.graph.json',
    '/__mirror/generated': 'live.generated.json',
    '/__mirror/populated': 'live.populated.json',
  }
  const scripts: Record<string, string> = {
    '/__mirror/generate': 'generate.js',
    '/__mirror/populate': 'populate.js',
  }
  return {
    name: 'live-mirror',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const script = req.method === 'GET' ? scripts[req.url?.split('?')[0] ?? ''] : undefined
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
