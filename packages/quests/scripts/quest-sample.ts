// Shared quest-sampling used by the dev tooling (gen-modules → the committed data/
// artifact, gen-eval-set → the ephemeral eval corpus). This is now a thin alias over
// the package's PUBLIC composition API (src/compose.ts), so the tooling generates
// quests the exact same way a consumer would with `composeQuest`.
//
// `composeQuest(core, seed)` === the old `sampleQuest(core, seed)`: resetCounter() +
// a fixed seed make the output byte-stable between runs.
export { composeQuest as sampleQuest, stripTransitions } from '../src/compose.ts'
