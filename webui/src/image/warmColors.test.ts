import { describe, expect, it } from 'vitest'
import { legacyAdjustFrame } from './dither'
import { imageDefaults, directPreviewFrame } from './optimize'
import { paletteForColor } from './processing'
import { remapCoolColors } from './warmColors'

function luminance(r: number, g: number, b: number) {
  const linear = [r, g, b].map(byte => byte <= 10 ? byte / 255 / 12.92 : ((byte / 255 + .055) / 1.055) ** 2.4)
  return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]
}

function renderCoolSwatch(color: number, rgb: readonly number[]) {
  const frame = { width: 32, height: 32, data: new Uint8ClampedArray(32 * 32 * 4) }
  const rgba = [...rgb, 255]
  for (let offset = 0; offset < frame.data.length; offset += 4) frame.data.set(rgba, offset)
  remapCoolColors(frame.data, color)
  return directPreviewFrame(legacyAdjustFrame(frame, imageDefaults.contrast), {
    algorithm: 'auto', preset: 'balanced', color, contrast: imageDefaults.contrast, strength: imageDefaults.strength, heavyInk: false,
  })!.data
}

describe('warm colors', () => {
  it.each([2, 3])('preserves luminance and leaves skin, neutrals and transparent pixels unchanged on palette %i', color => {
    const unchanged = [216, 153, 118, 255, 103, 62, 44, 255, 133, 138, 137, 255, 20, 90, 184, 0, 255, 255, 255, 255]
    const cool = [20, 90, 184, 255, 35, 173, 85, 255, 78, 157, 224, 255]
    const pixels = new Uint8ClampedArray([...cool, ...unchanged])
    remapCoolColors(pixels, color)
    expect([...pixels.slice(cool.length)]).toEqual(unchanged)
    for (let offset = 0; offset < cool.length; offset += 4) {
      expect(luminance(pixels[offset], pixels[offset + 1], pixels[offset + 2]))
        .toBeCloseTo(luminance(cool[offset], cool[offset + 1], cool[offset + 2]), 2)
    }
  })

  it('uses yellow for foliage and light blue sky with four inks, and red accents with three', () => {
    const yellow = paletteForColor(3)[3].perceived
    const red = paletteForColor(2)[2].perceived
    const count = (data: Uint8ClampedArray, rgb: readonly number[]) => {
      let hits = 0
      for (let offset = 0; offset < data.length; offset += 4) {
        if (data[offset] === rgb[0] && data[offset + 1] === rgb[1] && data[offset + 2] === rgb[2]) hits++
      }
      return hits
    }
    for (const rgb of [[35, 173, 85], [78, 157, 224]]) {
      expect(count(renderCoolSwatch(3, rgb), yellow)).toBeGreaterThan(512)
      expect(count(renderCoolSwatch(2, rgb), yellow)).toBe(0)
    }
    expect(count(renderCoolSwatch(2, [20, 90, 184]), red)).toBeGreaterThan(128)
    expect(count(renderCoolSwatch(3, [20, 90, 184]), red)).toBeGreaterThan(128)
  })

  it.each([1, 4, 10])('leaves palette %i alone', color => {
    const pixels = new Uint8ClampedArray([25, 94, 193, 255])
    remapCoolColors(pixels, color)
    expect([...pixels]).toEqual([25, 94, 193, 255])
  })
})
