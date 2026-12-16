import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { creationPixelFonts, defaultCreationTypography, estimateCreationPpi, newControlTypography, loadCreationFont, pixelFontSize, pixelFontSizes, rasterCreationText } from './creationFonts'

vi.mock('./optionalAssets', () => ({
  loadOptionalAsset: async (name: string) => {
    const file = name.slice('pixel'.length).toLowerCase()
    return `data:application/gzip;base64,${readFileSync(new URL(`../assets/fonts/creation-${file}.bin.gz`, import.meta.url)).toString('base64')}`
  },
}))

const style = { fontSize: 12, color: '#000000', bold: false }

beforeAll(async () => { await Promise.all(creationPixelFonts.map(font => loadCreationFont(font.asset))) })

describe('creation pixel fonts', () => {
  it('doubles each source pixel without losing strokes at the 2× size', () => {
    const font = creationPixelFonts[0]
    const native = rasterCreationText('过期未读 · 晶鑫', { ...style, fontFamily: font.family })!
    const double = rasterCreationText('过期未读 · 晶鑫', { ...style, fontFamily: font.family, fontSize: 24 })!
    expect(native.mask.some(Boolean)).toBe(true)
    expect([double.width, double.height, double.advance]).toEqual([native.width * 2, native.height * 2, native.advance * 2])
    const repeated = Uint8Array.from(double.mask, (_, i) => {
      const row = Math.floor(i / double.width / 2)
      const column = Math.floor((i % double.width) / 2)
      return native.mask[row * native.width + column]
    })
    expect(double.mask).toEqual(repeated)
    expect(pixelFontSize(font, 17)).toBe(18)
  })

  it('scales 12px glyphs to 18px with integral edges and caps new sizes at 120', () => {
    const font=creationPixelFonts[0]
    expect(pixelFontSizes(font).slice(0,3)).toEqual([12,18,24])
    for(const item of creationPixelFonts) expect(Math.max(...pixelFontSizes(item))).toBeLessThanOrEqual(120)
    const draw=(fontSize:number)=>rasterCreationText('日月星', {...style,fontSize,fontFamily:font.family})!
    const original=draw(12), large=draw(18)
    expect(large.advance).toBe(original.advance*1.5)
    expect(large.mask.length).toBe(large.width*large.height)
    expect(new Set(large.mask)).toEqual(new Set([0,1]))
    expect(draw(240).advance).toBe(original.advance*20)
  })

  it('uses all five distinct WenQuanYi native strikes and one-bit glyphs for each family', () => {
    const song = creationPixelFonts[3]
    const masks = new Set(song.sizes.map(fontSize => {
      const raster = rasterCreationText('日历刷新', { ...style, fontFamily: song.family, fontSize })!
      return `${raster.width}/${Buffer.from(raster.mask).toString('base64')}`
    }))
    expect(masks.size).toBe(5)
    for (const font of creationPixelFonts) {
      const mask = rasterCreationText('国', { ...style, fontFamily: font.family, fontSize: font.sizes[0] })!.mask
      expect(new Set(mask)).toEqual(new Set([0, 1]))
    }
  })
  it('uses the Fusion native strikes for small labels and keeps the compact timetable times', () => {
    const fusion = creationPixelFonts.find(font => font.family === 'InkTag Pixel Fusion')!
    expect(fusion.sizes).toEqual([8, 10, 12])
    const glyphs = fusion.sizes.map(fontSize =>
      rasterCreationText('四', { ...style, fontFamily: fusion.family, fontSize })!)
    expect(new Set(glyphs.map(glyph => glyph.advance)).size).toBe(3)
    const small = defaultCreationTypography(212, 104)
    expect(small).toEqual({ fontFamily: fusion.family, fontSize: 10 })
    expect(defaultCreationTypography(400, 300)).toEqual({ fontFamily: 'InkTag Pixel Body', fontSize: 12 })
    expect(Math.round(estimateCreationPpi(400,300)!)).toBe(119)
    expect(Math.round(estimateCreationPpi(552,768)!)).toBe(238)
    expect(newControlTypography(400,300)).toMatchObject({typography:{fontSize:12},widthScale:1})
    expect(newControlTypography(768,552)).toMatchObject({typography:{fontSize:24},widthScale:2})
    for (const [w,h] of [[212,104],[300,400],[400,300]]) {
      expect(newControlTypography(w,h).typography).toEqual({fontFamily:creationPixelFonts[0].family,fontSize:12})
    }
    for (const [w,h] of [[401,200],[301,400],[800,480]]) expect(newControlTypography(w,h).typography.fontSize).toBe(24)
    expect(estimateCreationPpi(152,296)).toBeUndefined()
    expect(estimateCreationPpi(123,456)).toBeUndefined()
    const plain = rasterCreationText('08:00', { ...style, ...small })!
    const bold = rasterCreationText('08:00', { ...style, ...small, bold: true })!
    expect(bold.advance).toBe(plain.advance)
  })

  it('keeps Muzai’s original narrow 8 px advance for common Han characters', () => {
    const compact = creationPixelFonts[1]
    expect(rasterCreationText('中文列表', { ...style, fontFamily: compact.family })?.advance).toBe(32)
  })

  it('preserves a blank column in bold timetable headings without widening times', () => {
    const fontFamily = creationPixelFonts[0].family
    const normal = { ...style, fontFamily }
    const bold = { ...normal, bold: true }
    const heading = rasterCreationText('周四', bold)!
    expect(heading.width).toBe(25)
    for (let y = 0; y < heading.height; y++) expect(heading.mask[y * heading.width + 12]).toBe(0)
    expect(rasterCreationText('周四', normal)!.advance).toBe(24)
    expect(rasterCreationText('08:00', bold)!.advance).toBe(rasterCreationText('08:00', normal)!.advance)
  })
})
