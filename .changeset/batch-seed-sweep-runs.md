---
'graph-grammar-react': minor
---

Add batch ("seed sweep") runs to the left run rail. Choose how many runs to perform and either sweep a consecutive **range** of seeds (reproducible) or use fresh **random** seeds (broader exploration); the grammar is run to completion once per seed and every output is captured. A navigator then lets you flip through the results , prev/next buttons plus a clickable chip per run , loading each run's final graph onto the canvas with its seed and node/edge/step counts. Backed by new `AppState.runBatch` / `showBatchRun` / `nextBatchRun` / `prevBatchRun` / `clearBatch` and the `batchRuns` / `batchIndex` / `batchActive` views; results are cleared automatically when the grammar or start axiom changes.
