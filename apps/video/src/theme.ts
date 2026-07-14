// Brand tokens for the video overlays (titles, captions, outro). The Kiberon Labs
// violet + the demo shell's dark background, so overlays sit naturally on top of
// the real workbench UI. Fonts fall back gracefully when Geist isn't installed.
export const theme = {
  bg: '#0d1117',
  panel: '#161b22',
  text: '#e6edf3',
  muted: '#9198a1',
  accent: '#8b5cf6',
  accentSoft: '#c4b5fd',
  good: '#2f9e44',
  font: "'Geist', 'Inter', 'Segoe UI', system-ui, sans-serif",
  mono: "'Geist Mono', 'JetBrains Mono', Consolas, monospace",
} as const
