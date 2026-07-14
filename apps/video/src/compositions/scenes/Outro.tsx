// Call to action: install command, repo URL, attribution. Staggered fade-ins.
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { theme } from '../../theme.ts'

export function Outro() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const fadeIn = (delaySeconds: number) =>
    interpolate(frame, [fps * delaySeconds, fps * (delaySeconds + 0.6)], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', color: theme.text, gap: 36 }}>
      <div style={{ fontSize: 92, fontWeight: 800, letterSpacing: -2, opacity: fadeIn(0) }}>
        graph<span style={{ color: theme.accent }}>-</span>grammar
      </div>
      <div
        style={{
          fontFamily: theme.mono,
          fontSize: 42,
          background: theme.panel,
          border: `1px solid ${theme.accent}`,
          borderRadius: 10,
          padding: '18px 40px',
          opacity: fadeIn(0.8),
        }}
      >
        <span style={{ color: theme.muted }}>$ </span>npm install graph-grammar
      </div>
      <div style={{ fontSize: 34, color: theme.accentSoft, opacity: fadeIn(1.6) }}>
        github.com/Kiberon-Labs/graph-grammar
      </div>
      <div style={{ fontSize: 26, color: theme.muted, marginTop: 24, opacity: fadeIn(2.2) }}>
        MIT licensed · a Kiberon Labs project
      </div>
    </AbsoluteFill>
  )
}
