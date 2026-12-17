import { afterEach, expect, it, vi } from 'vitest'
import { loadOptionalAsset } from './optionalAssets'
import { systemFontOptions } from './fonts'

vi.mock('./optionalAssets', () => ({ loadOptionalAsset: vi.fn().mockResolvedValue('data:font/woff2;base64,YWJj') }))

class FakeFace { status = 'loaded'; async load() { return this } }

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('does not load a calligraphy asset for device or system fonts', async () => {
  vi.stubGlobal('FontFace', FakeFace)
  const { ensureBundledFont } = await import('./bundledFonts')
  vi.mocked(loadOptionalAsset).mockClear()
  await expect(ensureBundledFont('wqy9-lunar')).resolves.toBeUndefined()
  for (const font of systemFontOptions) await expect(ensureBundledFont(font.family)).resolves.toBeUndefined()
  expect(loadOptionalAsset).not.toHaveBeenCalled()
})

it('waits for the actual bundled face and shares concurrent requests', async () => {
  const load = vi.fn().mockResolvedValue([{ status: 'loaded' }])
  vi.stubGlobal('document', { fonts: { load, add: vi.fn() } })
  vi.stubGlobal('FontFace', FakeFace)
  const { ensureBundledFont } = await import('./bundledFonts')
  await Promise.all([ensureBundledFont('ma-shan-zheng'), ensureBundledFont('"InkTag Ma Shan Zheng"')])
  expect(load).toHaveBeenCalledTimes(1)
})

it('does not silently treat an absent font as loaded; failed requests can retry', async () => {
  const load = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ status: 'loaded' }])
  vi.stubGlobal('document', { fonts: { load, add: vi.fn() } })
  vi.stubGlobal('FontFace', FakeFace)
  const { ensureBundledFont } = await import('./bundledFonts')
  await expect(ensureBundledFont('ma-shan-zheng')).rejects.toThrow('浏览器未能载入该字体')
  await expect(ensureBundledFont('ma-shan-zheng')).resolves.toBeUndefined()
})

it('reports a download failure separately and allows the same font to be retried', async () => {
  const { ensureBundledFont } = await import('./bundledFonts')
  vi.mocked(loadOptionalAsset).mockRejectedValueOnce(new Error('Optional resource timed out'))
  vi.stubGlobal('document', { fonts: { load: vi.fn().mockResolvedValue([{ status: 'loaded' }]), add: vi.fn() } })
  vi.stubGlobal('FontFace', FakeFace)
  await expect(ensureBundledFont('ma-shan-zheng')).rejects.toThrow('字体资源加载失败')
  await expect(ensureBundledFont('ma-shan-zheng')).resolves.toBeUndefined()
})
