# @graph-grammar/video

Marketing & demo video generation for graph-grammar, built on [Remotion](https://remotion.dev).

The flagship composition, `DemoTour`, is a narrated walkthrough of the workbench's capabilities. It doesn't fake the UI with screenshots: every workbench scene **mounts the real `<Workbench>` component** from `graph-grammar-react`, loads a bundled example grammar, and drives the engine (`app.step()`) off the video clock — the same code path a user clicking "step" exercises.

## How it fits together

```
src/narration/script.ts     what the voice says + which visual runs under each line
scripts/generate-voice.ts   script → TTS → public/narration/*.mp3 + manifest.json
src/narration/timeline.ts   manifest → frame ranges (calculateMetadata)
src/compositions/…          the scenes (Intro / WorkbenchScene / Outro)
```

Scene lengths are never hardcoded. `calculateMetadata` reads the generated manifest and sizes every scene to its voice line (+ a small tail), so re-recording the voiceover retimes the whole video. With no manifest, scenes use `fallbackSeconds` and play silent — the studio works before any API key is configured.

## Usage

From the repo root:

```sh
pnpm install
npm run build:editor          # workbench must be built (dist/) before studio/render

# 1. Generate the voiceover (once, and after script edits)
cp apps/video/.env.example apps/video/.env   # fill in ELEVENLABS_API_KEY (or switch to openai)
npm run voice:video

# 2. Preview / iterate
npm run dev:video             # Remotion studio

# 3. Render
npm run render:video          # → apps/video/out/demo-tour.mp4
npm run thumbnail:video       # → apps/video/out/thumbnail.png (1920×1080 cover image)
```

### Voice generation

`npm run voice` is incremental: lines whose text hasn't changed reuse their existing MP3, so tweaking one sentence doesn't re-bill the whole script. `VOICE_FORCE=1` regenerates everything (do this after changing voice or provider).

The TTS provider sits behind a small adapter (`scripts/tts/provider.ts`): **ElevenLabs** by default, **OpenAI** via `TTS_PROVIDER=openai`. Adding a provider is one file + one factory case.

## Editing the tour

- **Change what's said / shown**: edit `src/narration/script.ts`. Each scene picks a bundled example by key (`graph-grammar/examples`), a caption, an optional `stepEveryNFrames` cadence for live rewriting, an optional `layout` override (default: baked force — see caveats; `dagre`/`elk` for a layered look), and an optional `viewPlan` to flip between the graph canvas and the rule editor at fractions of the scene. Then rerun `pnpm voice`.
- **Scene ids name the MP3s** — renaming an id orphans its audio (harmless, but rerun `pnpm voice`).
- **Node styling** mirrors the public demo shell (`src/nodeStyle.ts` ⇆ `apps/web/src/main.tsx`); keep them in sync.

## Determinism caveats

- Engine stepping is frame-keyed with a catch-up loop, so chunked renders replay the same rewrite sequence — the engine's stochastic strategy is always seeded (Mulberry32, `grammar.config.seed`, default 12345). Change the seed in the example grammar to get a different (but still reproducible) run.
- **Force layouts are baked, not live** (`bakedForce.ts`): the live d3-force sim ticks on its own clock and every rewrite re-heats it, which renders as constant bouncing. Instead, the same force physics is run to convergence off-screen after each engine step and node positions are eased between the settled keyframes on the video clock, pinned (`fx`/`fy`) so the canvas's own sim can't fight the tween. Set `layout: 'dagre' | 'elk'` on a scene for a layered look instead (those snap per step).
- **Never derive anything from engine node ids** — they're random per process, so every render chunk (a fresh headless page cold-replaying the scene) would bake different layouts. Seed by node _index_: insertion order is deterministic because the engine's rewrite RNG is seeded (Mulberry32). With that respected, renders are bit-reproducible (same frame → identical pixels).
