import { describe, it, expect } from 'vitest'
import {
  defaultSettings,
  clampSettings,
  mergeSettings,
  serializeSettings,
  parseSettings,
  FORCE_BOUNDS,
  type WorkbenchSettings,
} from '../src/settings.ts'

describe('workbench settings', () => {
  it('defaults are a fresh deep copy each call', () => {
    const a = defaultSettings()
    const b = defaultSettings()
    expect(a).toEqual(b)
    a.force.charge = -999
    expect(b.force.charge).toBe(-120) // not shared
  })

  it('round-trips through serialize → parse', () => {
    const s: WorkbenchSettings = {
      ...defaultSettings(),
      layout: 'dagre',
      showLabels: false,
      force: { charge: -800, linkDistance: 120, collideRadius: 30, pull: 9 },
      labelPulls: { Start: 180, Gym: 0, Boss: 45 },
    }
    const res = parseSettings(serializeSettings(s))
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.settings).toEqual(s)
  })

  it('clamps out-of-range force values', () => {
    const clamped = clampSettings({
      ...defaultSettings(),
      force: { charge: -99999, linkDistance: -5, collideRadius: 9999 },
    })
    expect(clamped.force.charge).toBe(FORCE_BOUNDS.charge.min)
    expect(clamped.force.linkDistance).toBe(FORCE_BOUNDS.linkDistance.min)
    expect(clamped.force.collideRadius).toBe(FORCE_BOUNDS.collideRadius.max)
  })

  it('repulsion can be dialled well past the old default (dense-graph spread)', () => {
    const clamped = clampSettings({ ...defaultSettings(), force: { ...defaultSettings().force, charge: -1500 } })
    expect(clamped.force.charge).toBe(-1500) // within bounds, preserved
  })

  it('mergeSettings fills missing fields from defaults', () => {
    const merged = mergeSettings({ force: { charge: -300 } as never })
    expect(merged.force.charge).toBe(-300)
    expect(merged.force.linkDistance).toBe(defaultSettings().force.linkDistance)
    expect(merged.layout).toBe('force')
    expect(merged.showLabels).toBe(true)
  })

  it('rejects an unknown layout, falling back to force', () => {
    const merged = mergeSettings({ layout: 'spaghetti' as never })
    expect(merged.layout).toBe('force')
  })

  it('parses a bare (unwrapped) settings object', () => {
    const res = parseSettings(JSON.stringify({ layout: 'elk', preview: false }))
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.settings.layout).toBe('elk')
      expect(res.settings.preview).toBe(false)
    }
  })

  it('reports an error for non-JSON / non-object input', () => {
    expect(parseSettings('not json').ok).toBe(false)
    expect(parseSettings('42').ok).toBe(false)
  })

  it('defaults to no label-colour overrides', () => {
    expect(defaultSettings().labelColors).toEqual({})
  })

  it('keeps only valid hex label-colour overrides, dropping bad entries', () => {
    const clamped = clampSettings({
      ...defaultSettings(),
      labelColors: {
        Stage: '#ff8800', // ok (6-digit)
        End: '#f80', // ok (3-digit)
        Bad: 'red', // dropped (not hex)
        Empty: '#12', // dropped (wrong length)
        '': '#ffffff', // dropped (empty label)
      } as never,
    })
    expect(clamped.labelColors).toEqual({ Stage: '#ff8800', End: '#f80' })
  })

  it('round-trips label-colour overrides through serialize → parse', () => {
    const s: WorkbenchSettings = { ...defaultSettings(), labelColors: { Quest: '#abcdef', Token: '#123456' } }
    const res = parseSettings(serializeSettings(s))
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.settings.labelColors).toEqual({ Quest: '#abcdef', Token: '#123456' })
  })

  it('keeps only well-formed label pulls and clamps the pull strength', () => {
    const clamped = clampSettings({
      ...defaultSettings(),
      force: { ...defaultSettings().force, pull: 999 },
      labelPulls: { Start: 180, Gym: -90, Big: 725, Bad: 'sideways', Nan: NaN, '': 90 } as never,
    })
    // Angles normalise into [0, 360); junk entries drop.
    expect(clamped.labelPulls).toEqual({ Start: 180, Gym: 270, Big: 5 })
    expect(clamped.force.pull).toBe(FORCE_BOUNDS.pull.max)
  })

  it('converts side-name pulls from older settings to angles', () => {
    const merged = mergeSettings({ labelPulls: { Start: 'left', Gym: 'right', Up: 'up', Down: 'down' } } as never)
    expect(merged.labelPulls).toEqual({ Start: 180, Gym: 0, Up: 90, Down: 270 })
  })

  it('fills label pulls in for older settings that lack them', () => {
    const merged = mergeSettings({ force: { charge: -200 } } as never)
    expect(merged.labelPulls).toEqual({})
    expect(merged.force.pull).toBe(defaultSettings().force.pull)
  })
})
