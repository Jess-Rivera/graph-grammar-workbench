import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// Resolve the engine from source (as apps/web does) so the react package's tests
// don't require a pre-built `graph-grammar/dist`. Without this, `graph-grammar`
// resolves via package.json exports to `./dist/index.js`, which does not exist in
// CI (the engine isn't built in the test job). Order matters: more specific first.
const pkg = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// The node-appearance helpers (nodePaint.ts) are pure , no DOM, no canvas , so
// they run in a plain node environment with a hand-rolled mock 2D context.
export default defineConfig({
  resolve: {
    alias: [
      { find: 'graph-grammar/examples', replacement: pkg('graph-grammar/src/examples.ts') },
      { find: 'graph-grammar', replacement: pkg('graph-grammar/src/index.ts') },
    ],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
