// Custom node rendering for the examples the tour visits. This mirrors the demo
// shell's resolver (apps/web/src/main.tsx) so the video shows the same look the
// public demo has — keep the two in sync when the shell's styling changes.
import type { NodeStyleResolver } from 'graph-grammar-react'

export const nodeStyle: NodeStyleResolver = (node) => {
  // "Infection Spread": tell susceptible / infected / recovered people apart.
  if (node.label === 'person') {
    switch (node.props.state) {
      case 'I':
        return {
          shape: 'diamond',
          radius: 16,
          fill: '#fa5252',
          stroke: '#fff0f0',
          ring: '#ff8787',
          glyph: '!',
          textColor: '#fff',
        }
      case 'R':
        return { shape: 'circle', radius: 11, fill: '#2f9e44', stroke: '#d3f9d8', glyph: '✓', textColor: '#fff' }
      default:
        return { shape: 'circle', radius: 8, fill: '#495057', stroke: '#868e96', text: null }
    }
  }

  // "Fallout: Quest Chains": giver, mandatory spine, side-steps, terminals, cursor.
  switch (node.label) {
    case 'Quest':
      return { shape: 'square', radius: 15, fill: '#f08c00', stroke: '#ffe8cc', glyph: '☢', textColor: '#fff' }
    case 'Stage':
      return {
        shape: 'circle',
        radius: 12,
        fill: node.props.visited ? '#3b5bdb' : '#4263eb',
        stroke: '#dbe4ff',
        textColor: '#fff',
        opacity: node.props.visited ? 0.6 : 1,
      }
    case 'Optional':
      return {
        shape: 'circle',
        radius: 10,
        fill: '#7048e8',
        stroke: '#d0bfff',
        textColor: '#fff',
        opacity: node.props.visited ? 0.55 : 0.85,
      }
    case 'End':
      return {
        shape: 'circle',
        radius: 14,
        fill: '#2f9e44',
        stroke: '#d3f9d8',
        ring: node.props.reached ? '#b2f2bb' : undefined,
        glyph: '✓',
        textColor: '#fff',
      }
    case 'Fail':
      return {
        shape: 'diamond',
        radius: 14,
        fill: '#e03131',
        stroke: '#ffe3e3',
        ring: node.props.reached ? '#ffc9c9' : undefined,
        glyph: '✕',
        textColor: '#fff',
      }
    case 'Token':
      return { shape: 'circle', radius: 7, fill: '#f783ac', stroke: '#fff0f6', text: null }
  }

  return undefined
}
