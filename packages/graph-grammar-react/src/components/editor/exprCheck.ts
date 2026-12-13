import { createContext, useContext } from 'react'
import { exprNames, exprProblems } from 'graph-grammar'
import { useApp } from '../../AppContext.tsx'

// ============================================================================
// Live checks for expressions typed in the editor. Where a box sits decides
// which node names it may use, so the inspector wraps each panel in a
// provider saying what is in reach.
// ============================================================================

export interface ExprReach {
  /** Pattern node names in reach (see patternRefs). */
  refs: string[]
  /** Whether `this` stands for a node here. */
  allowThis: boolean
}

export const ExprReachContext = createContext<ExprReach | null>(null)

/** Problems in one expression (parse errors, unknown names); empty when fine or when `src` is null. */
export function useExprCheck(src: string | null): string[] {
  const app = useApp()
  const reach = useContext(ExprReachContext)
  if (src === null) return []
  const globals = app.globals.map((g) => g.name)
  // Without a provider, node names cannot be checked: accept whatever is named.
  const known = reach ?? { refs: exprNames(src).refs, allowThis: true }
  return exprProblems(src, { globals, refs: known.refs, allowThis: known.allowThis })
}
