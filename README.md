# Graph Grammar

[![graph-grammar](https://img.shields.io/npm/v/graph-grammar?label=graph-grammar)](https://www.npmjs.com/package/graph-grammar)
[![graph-grammar-react](https://img.shields.io/npm/v/graph-grammar-react?label=graph-grammar-react)](https://www.npmjs.com/package/graph-grammar-react)
[![@kiberon-labs/quests](https://img.shields.io/npm/v/%40kiberon-labs%2Fquests?label=@kiberon-labs/quests)](https://www.npmjs.com/package/@kiberon-labs/quests)
[![Native Release](https://github.com/Kiberon-Labs/graph-grammar/actions/workflows/native-release.yml/badge.svg)](https://github.com/Kiberon-Labs/graph-grammar/actions/workflows/native-release.yml)

![](./docs/public/og-graph.jpg)

<a href="https://www.producthunt.com/products/kiberon-lab-graph-grammar/reviews/new?utm_source=badge-product_review&utm_medium=badge&utm_source=badge-kiberon&#0045;lab&#0045;graph&#0045;grammar" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/product_review.svg?product_id=1268478&theme=neutral" alt="Kiberon&#0032;Lab&#0032;&#0124;&#0032;Graph&#0032;Grammar&#0032; - Identify&#0032;and&#0032;generate&#0032;content&#0032;using&#0032;relationships&#0032;rules&#0046; | Product Hunt" style="width: 250px; height: 54px;" width="250" height="54" /></a>

A fast, framework-agnostic **graph rewriting (graph grammar) engine**, plus an ecosystem built on it: an interactive visual editor, native bindings for non-JavaScript callers, and a quest-generation library.

You write transformations as **rules**: a left-hand-side _pattern_ to find, and a right-hand-side _result_ to put in its place. Draw the morphism that connects them, and the engine applies them across a host graph. That one idea drives L-system growth, procedural content (dungeons, quests), graph normalization, and model transformation.

📖 **[Read the docs and try the live demo at gg.kiberonlabs.com](https://gg.kiberonlabs.com)**

![](./public/ui.png)

## Packages

This is a **pnpm-workspaces monorepo**. Each link goes straight to that package's own README.

| Package                                                          | Published as                                                                           | What it is                                                                                                                                                                                     |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/graph-grammar`](packages/graph-grammar)               | **[`graph-grammar`](https://www.npmjs.com/package/graph-grammar)** · npm               | The framework-agnostic **engine**. Subgraph-isomorphism matching, rewriting with edge embedding, NACs, property expressions, and stochastic or parallel strategies. Only runtime dep is `zod`. |
| [`packages/graph-grammar-react`](packages/graph-grammar-react)   | **[`graph-grammar-react`](https://www.npmjs.com/package/graph-grammar-react)** · npm   | The embeddable **React editor**: the full visual workbench as a component, plus the building blocks to compose your own. Re-exports the engine.                                                |
| [`packages/quests`](packages/quests)                             | **[`@kiberon-labs/quests`](https://www.npmjs.com/package/@kiberon-labs/quests)** · npm | Grounded procedural **quest generation** built on the engine. 14 composable archetypes and a corpus of world-matched beats. Usable out of the box, and made to adapt to your own game.         |
| [`packages/graph-grammar-native`](packages/graph-grammar-native) | **`graph-grammar`** · crates.io                                                        | The same engine as a **Rust crate**, plus a native C-ABI `.dll`/`.so`/`.dylib` for C, C#, Python, or any non-JS caller. Verified bit-for-bit against the TS engine.                            |
| [`apps/web`](apps/web)                                           | `@graph-grammar/web` · private                                                         | A thin demo shell that mounts the editor: the live workbench at [gg.kiberonlabs.com](https://gg.kiberonlabs.com).                                                                              |
| [`docs`](docs)                                                   | `@graph-grammar/docs` · private                                                        | The documentation site (Astro and Starlight).                                                                                                                                                  |

## Install

Pick what you need. Each package is independent:

```sh
npm install graph-grammar                        # the engine (headless, framework-agnostic)
npm install graph-grammar-react                  # the embeddable visual editor (pulls in the engine)
npm install @kiberon-labs/quests graph-grammar   # procedural quest generation, on top of the engine
```

Not using JavaScript? The engine is also on **crates.io** as `graph-grammar`, with a C-ABI native library for other languages. See [`packages/graph-grammar-native`](packages/graph-grammar-native).

## Working in this repo

This repo uses **pnpm** (run `corepack enable` to get the version pinned in `packageManager`) and **[Turborepo](https://turbo.build)** to orchestrate tasks across the workspaces. Turbo builds each package's dependencies first, caches task results, and skips work whose inputs haven't changed.

```sh
pnpm install                                # install all workspaces

pnpm dev                                    # run the workbench (apps/web Vite dev server)
pnpm dev:docs                               # run the docs site (Astro)

pnpm build                                  # build engine, editor, quests, app, and docs
pnpm build:lib                              # just the engine
pnpm build:editor                           # just the React editor
pnpm --filter @kiberon-labs/quests build    # the quests library (regenerates its JSON grammars, then builds)

pnpm test                                    # run every package's test suite
pnpm typecheck                               # type-check the workspaces
```

Every command above runs through Turbo (see `turbo.json`), so tasks execute in dependency order and reuse the cache. The demo app and the editor consume the engine directly from source (via Vite aliases), so no pre-build is needed for `pnpm dev`; the `build`, `test`, and `typecheck` tasks build internal dependencies on demand via Turbo's `^build`.

## License

MIT © [Kiberon Labs](https://kiberonlabs.com)
