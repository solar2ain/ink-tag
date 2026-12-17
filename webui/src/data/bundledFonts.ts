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
    const request = loadOptionalAsset(asset).catch((cause: unknown) => {
      throw new Error('字体资源加载失败，请检查网络后重试。离线版请完整解压后打开。', { cause })
    }).then(async data => {
      // One payload supplies both the editor and exported-document aliases.
      try {
        const decoded = atob(data.slice(data.indexOf(',') + 1))
        const bytes = new Uint8Array(decoded.length)
        for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i)
        const faces = await Promise.all((asset === 'calligraphy' ? ['InkTag Ma Shan Zheng', 'Ma Shan Zheng'] : [family.slice(1, -1)]).map(async family => {
          const face = new FontFace(family, bytes)
          await face.load()
          return face
        }))
        for (const face of faces) document.fonts.add(face)
        const loadedFaces = await document.fonts.load(`24px ${family}`)
        if (!loadedFaces.length || loadedFaces.some(face => face.status !== 'loaded')) throw new Error(family)
      } catch (cause) {
        throw new Error('浏览器未能载入该字体，请重试或选择其他字体。', { cause })
      }
    }).catch(error => { loading.delete(asset); throw error })
    loading.set(asset, request)
    return request
  }))
}
