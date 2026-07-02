# Quest eval — LLM-as-judge (GPT-OSS) via promptfoo

[promptfoo](https://promptfoo.dev) eval that scores each generated example quest on
three rubrics, judged by **GPT-OSS**. **Coherence** is weighted highest (2× = 0.5 of
the composite); **excitement** and **player agency** are 1× each (0.25 each).

This is the promptfoo harness for the same rubric the `judge` npm script
(`scripts/judge-quests.ts`) applies via direct OpenAI-compatible calls — use whichever
you prefer; both reuse the shared reifier and run on GPT-OSS.

## How it works

```
data/quests/<key>.sample.graph.json        (generated quest graph)
        │  tests.ts → scripts/reify.ts (shared reifier)
        ▼
   reified linear story  ──echo──►  GPT-OSS judge (llm-rubric ×3, weighted)  ──►  scores
```

- `scripts/reify.ts` — walks a quest graph into one linear story (branches as option
  sets, parallel forks as `MEANWHILE` blocks). The artifact under judgement.
- `eval/tests.ts` — one promptfoo test per quest; passes the story as the `story` var.
- `promptfooconfig.yaml` — the built-in `echo` provider (returns the story) + the
  GPT-OSS judge and the three weighted rubrics.

## Prerequisites

1. Generate the quests to evaluate:
   ```sh
   corepack pnpm --filter graph-grammar-quests run generate
   ```
2. An **OpenRouter** API key (the judge is GPT-OSS via [OpenRouter](https://openrouter.ai)).
   Copy the template and fill it in — both promptfoo and the `judge` script load this
   `.env` automatically (no global export needed):
   ```sh
   cp .env.example .env        # in packages/graph-grammar-learn, then set OPENROUTER_API_KEY
   ```
   The judge model is env-selectable via `JUDGE_MODEL` (the same var the `judge`
   script uses), defaulting to `openai/gpt-oss-120b` — set `JUDGE_MODEL=openai/gpt-oss-20b`
   in `.env` for a cheaper/faster judge.

## Run

```sh
npm run eval   
npm run view                            # open the results web UI
```

Each quest gets a composite score (coherence-weighted) plus per-metric scores
(`coherence` / `excitement` / `player-agency`) you can sort and compare in the UI.

## Judging with a different GPT-OSS runtime

To run GPT-OSS somewhere other than OpenRouter (Ollama, vLLM, LM Studio, llama.cpp,
or another hosted gateway), replace the `defaultTest.options.provider` block in
`promptfooconfig.yaml` — e.g. a local OpenAI-compatible server:

```yaml
provider:
  id: openai:chat:gpt-oss-20b
  config:
    apiBaseUrl: http://localhost:11434/v1 # e.g. Ollama's OpenAI-compatible endpoint
    apiKey: ollama # dummy for keyless local servers
    temperature: 0
```

The rubrics and weights are unchanged — only the judge backend moves. (The
`scripts/judge-quests.ts` path takes the same settings via `JUDGE_BASE_URL` /
`JUDGE_MODEL` / `JUDGE_API_KEY` env vars; it defaults to OpenRouter too.)
