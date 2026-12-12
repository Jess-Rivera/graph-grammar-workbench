// Geometry for a node body that is a circle of radius `r` when its text fits,
// else a pill (stadium) of height 2r, `halfWidth` wide on each side of the
// centre. A circle is the pill with halfWidth === r. Shared by the rule editor
// (SVG) and the host graph view (canvas).

/** Signed distance from a point (relative to the centre) to the body edge: < 0 inside. */
export function pillDistance(dx: number, dy: number, halfWidth: number, r: number): number {
  return Math.hypot(Math.max(0, Math.abs(dx) - (halfWidth - r)), dy) - r
}

/** Distance from the centre to the body edge along the unit direction (ux, uy). */
export function pillReach(ux: number, uy: number, halfWidth: number, r: number): number {
  let inside = 0
  let outside = halfWidth + r
  for (let i = 0; i < 20; i++) {
    const mid = (inside + outside) / 2
    if (pillDistance(ux * mid, uy * mid, halfWidth, r) < 0) inside = mid
    else outside = mid
  }
  return inside
}

/** Trace the body outline as a canvas path (call fill / stroke after). */
export function tracePill(ctx: CanvasRenderingContext2D, x: number, y: number, halfWidth: number, r: number) {
  const straight = Math.max(0, halfWidth - r)
  ctx.beginPath()
  ctx.moveTo(x - straight, y - r)
  ctx.lineTo(x + straight, y - r)
  ctx.arc(x + straight, y, r, -Math.PI / 2, Math.PI / 2)
  ctx.lineTo(x - straight, y + r)
  ctx.arc(x - straight, y, r, Math.PI / 2, (3 * Math.PI) / 2)
  ctx.closePath()
}
