import { loadOptionalAsset } from './optionalAssets'

import { calligraphyFamily, displayFonts } from './bundledFontMetadata'
export { calligraphyFamily, calligraphyFont } from './bundledFontMetadata'
const fonts = [{ asset: 'calligraphy', family: calligraphyFamily }, ...displayFonts] as const
const loading = new Map<string, Promise<void>>()

function matchingFonts(value: string) {
  return fonts.filter(font => font.asset === 'calligraphy'
    ? /Ma Shan Zheng|ma-shan-zheng/.test(value)
    : value.includes(font.family.slice(1, -1)))
}

export function bundledFontKey(value: string) {
  return matchingFonts(value).map(font => font.family).join(',')
}

export async function ensureBundledFont(value: string): Promise<void> {
  await Promise.all(matchingFonts(value).map(({asset, family}) => {
    const existing = loading.get(asset)
    if (existing) return existing
    const request = loadOptionalAsset(asset).then(async data => {
      // One payload supplies both the editor and exported-document aliases.
      const bytes = Uint8Array.from(atob(data.split(',')[1]), character => character.charCodeAt(0))
      const faces = await Promise.all((asset === 'calligraphy' ? ['InkTag Ma Shan Zheng', 'Ma Shan Zheng'] : [family.slice(1, -1)]).map(async family => {
        const face = new FontFace(family, bytes)
        await face.load()
        return face
      }))
      for (const face of faces) document.fonts.add(face)
      return document.fonts.load(`24px ${family}`)
    }).then((faces) => {
      if (!faces.length || faces.some((face) => face.status !== 'loaded')) throw new Error('内置书法字体未能加载，请重试；未使用系统字体代替。')
    }).catch(() => { loading.delete(asset); throw new Error('书法字体资源未能加载，请补齐 assets 中的可选资源后重试；未使用系统字体代替。') })
    loading.set(asset, request)
    return request
  }))
}
