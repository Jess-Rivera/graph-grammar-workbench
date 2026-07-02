import type { Graph } from 'graph-grammar'

// ============================================================================
// Source-adapter seam. Designed now, exercised later: today the only corpus is
// the engine's own example grammars (see corpus/engine-adapter.ts), but a real
// heterogeneous quest corpus (Twine exports, hand-authored JSON, scraped wiki
// tables) plugs in by implementing this same two-method contract — everything
// downstream (validity, eval, induction) consumes canonical `Graph`s and never
// learns where they came from.
// ============================================================================

export interface SourceAdapter<Raw = unknown> {
  /** Stable identifier, e.g. 'engine-example', 'twine', 'json-quest'. */
  id: string
  /** Can this adapter handle the given raw input? */
  detect(raw: Raw): boolean
  /** Convert raw input into one-or-more canonical quest graphs (kinds stamped). */
  toCanonical(raw: Raw): Graph[]
}

export class AdapterRegistry {
  private adapters: SourceAdapter[] = []

  register(a: SourceAdapter): this {
    this.adapters.push(a)
    return this
  }

  /** First adapter whose `detect` accepts the input wins; throws if none match. */
  normalize(raw: unknown): Graph[] {
    for (const a of this.adapters) {
      if (a.detect(raw)) return a.toCanonical(raw)
    }
    throw new Error('no registered SourceAdapter matched the input')
  }
}
