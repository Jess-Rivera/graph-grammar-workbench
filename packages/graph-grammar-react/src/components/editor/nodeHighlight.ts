import { createContext, useContext } from 'react'

/**
 * The rule-editor node that an inspector control points at, so the canvas can
 * highlight it. Node ids are unique across the LHS, RHS and NAC panels.
 */
export interface NodeHighlight {
  id: string | null
  set: (id: string | null) => void
}

export const NodeHighlightContext = createContext<NodeHighlight>({ id: null, set: () => {} })

export const useNodeHighlight = () => useContext(NodeHighlightContext)

/** Handlers for a control whose value is a node id: highlight that node while hovered or focused. */
export function highlightProps(highlight: NodeHighlight, id: string | null | undefined) {
  return {
    onMouseEnter: () => highlight.set(id || null),
    onMouseLeave: () => highlight.set(null),
    onFocus: () => highlight.set(id || null),
    onBlur: () => highlight.set(null),
  }
}
