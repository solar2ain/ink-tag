import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { PNG } = createRequire(import.meta.url)('pngjs')
import { calendarRowExample, previewTimestamp } from './layoutPreviewTime'
import { layoutDefaultScaleQ8, layoutPagesForRevision, layoutScreensForRevision } from './layoutPreviewModel'
import { renderFirmwareNativePage } from '../device-gui/nativePageRenderer'

// Optional real-host integration gate; normal unit tests need neither WSL nor GCC.
describe.skipIf(process.env.INKTAG_PREVIEW_C_QA !== '1')('dated gallery C / browser parity', () => {
  for (const revision of ['v1'] as const) for (const weekStart of [1, 0] as const) {
    for (const [rows, time] of [[4, '00:00:00'], [5, '14:28:00'], [6, '23:59:59'], ['holiday', '06:45:12'], ['six-row-holiday', '06:45:12']] as const) {
      it(`${revision}: ${rows} rows, week start ${weekStart}, ${time}, all nine resolutions / three pages`, () => {
        const timestamp = rows === 'holiday' ? previewTimestamp('2026-09-20', time)!
          : rows === 'six-row-holiday' ? previewTimestamp('2026-05-09', time)! : calendarRowExample(rows, weekStart, time)
        const variant = 'base'
        const report = JSON.parse(execFileSync('python', ['tools/emulator/render-preview-time.py', revision,
          String(timestamp), String(weekStart), 'auto', variant], {
          cwd: fileURLToPath(new URL('../../../', import.meta.url)), encoding: 'utf8', timeout: 120_000,
        }))
        expect(report.timestamp).toBe(timestamp)
        expect(report.assets).toHaveLength(27)
        for (const screen of layoutScreensForRevision(revision)) for (const page of layoutPagesForRevision(revision)) {
          const scale = layoutDefaultScaleQ8(screen, revision) * 100 / 256
          const nativeUiScale = ({100: 1, 125: 4, 150: 2} as Record<number, number>)[scale]!
          const suffix = revision === 'v1' && page.id === 'calendar' ? `-week-${weekStart}` : ''
          const file = `${screen.id}-${page.id}-${scale}-${variant}${suffix}.png`
          const asset = report.assets.find((item: { file: string }) => item.file === file)
          const frame = renderFirmwareNativePage({ width: screen.width, height: screen.height, page: page.id,
            layoutRevision: revision, nativeUiScale, weekStart, timestamp, defaultMark: revision === 'v1' })
          const actualHash = createHash('sha256').update(frame.pixels).digest('hex')
          if (actualHash !== asset.pixelSha256) {
            const png = PNG.sync.read(readFileSync(fileURLToPath(new URL(`../../public${report.assetRoot}/${file}`, import.meta.url))))
            const differences = [...frame.pixels.entries()].filter(([i, p]) => p !== (png.data[i * 4] === 255 ? 0 : png.data[i * 4] === 23 ? 1 : 2))
            console.error(file, differences.length, differences.slice(0, 20).map(([i, p]) => [i % frame.width, Math.floor(i / frame.width), p, png.data[i * 4]]))
          }
          expect(actualHash, file).toBe(asset.pixelSha256)
        }
      }, 120_000)
    }
  }
})
