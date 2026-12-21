import { describe, it, expect } from 'vitest'
import {
  defaultSettings,
  clampSettings,
  mergeSettings,
  serializeSettings,
  parseSettings,
  type WorkbenchSettings,
} from '../src/settings.ts'

describe('workbench settings', () => {
  it('defaults are a fresh deep copy each call', () => {
    const a = defaultSettings()
    const b = defaultSettings()
    expect(a).toEqual(b)
    a.hiddenNodes.push('base')
    expect(b.hiddenNodes).toEqual([]) // not shared
  })

  it('round-trips through serialize → parse', () => {
    const s: WorkbenchSettings = {
      ...defaultSettings(),
      showLabels: false,
      hiddenEdges: ['cycle'],
    }
    const res = parseSettings(serializeSettings(s))
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.settings).toEqual(s)
  })

  it('mergeSettings fills missing fields from defaults', () => {
    const merged = mergeSettings({ preview: false })
    expect(merged.preview).toBe(false)
    expect(merged.showLabels).toBe(true)
  })

  it('drops the old layout and force fields from older settings', () => {
    const merged = mergeSettings({ layout: 'force', force: { charge: -300 }, labelPulls: { Start: 180 } } as never)
    expect(merged).toEqual(defaultSettings())
  })

  it('parses a bare (unwrapped) settings object', () => {
    const res = parseSettings(JSON.stringify({ preview: false }))
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.settings.preview).toBe(false)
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
})
