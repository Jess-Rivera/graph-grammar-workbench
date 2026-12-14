import { describe, expect, it } from 'vitest'
import { hexToHsv, hsvToHex, parseHex } from '../src/colors.ts'

describe('hex colours', () => {
  it('reads hex with or without #, 3 or 6 digits', () => {
    expect(parseHex('#1F51FF')).toBe('#1f51ff')
    expect(parseHex('1f51ff')).toBe('#1f51ff')
    expect(parseHex('#f80')).toBe('#ff8800')
    expect(parseHex('#12')).toBeNull()
    expect(parseHex('zzzzzz')).toBeNull()
  })

  it('round-trips through HSV', () => {
    for (const hex of ['#1f51ff', '#000000', '#ffffff', '#7b5dcd', '#ff0000', '#808080']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
    }
  })

  it('puts pure red at hue 0 and pure blue at hue 240', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hexToHsv('#0000ff').h).toBe(240)
  })
})
