// Run npm run generate:template-previews after editing built-in templates.
// The generator uses Playwright Chromium and Python with Pillow.
import { execFileSync } from 'node:child_process'
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, 'src/assets/template-previews')
const columns = 3, perAtlas = 9
const server = await createServer({ root, server: { hmr: false, host: '127.0.0.1', port: 0 } })
try {
  await server.listen()
  const { port } = server.httpServer.address()
  const base = 'http://127.0.0.1:' + port
  const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } : {})
  try {
    const page = await browser.newPage()
    await page.goto(base + '/index.html')
    const groups = await page.evaluate(async () => {
      const { templatesForScreens } = await import('/src/data/templates.ts')
      const { builtInScreenProfiles } = await import('/src/data/screenProfiles.ts')
      const configs = builtInScreenProfiles.map(profile => profile.config)
      const resolution = (width, height) => [Math.max(width, height), Math.min(width, height)].join('x')
      const colors = new Map()
      for (const { width, height, color } of configs) {
        const size = resolution(width, height)
        if (!colors.has(size)) colors.set(size, new Set([2]))
        colors.get(size).add(color)
      }
      const groups = {}
      for (const { sourceId, width, height, id } of templatesForScreens(configs)) {
        for (const color of colors.get(resolution(width, height)) ?? [2]) {
          const key = sourceId + '-' + color
          ;(groups[key] ??= []).push({ id, width, height, color })
        }
      }
      return groups
    })
    const outputFiles = new Set()
    const previews = {}
    await mkdir(output, { recursive: true })
    for (const [group, entries] of Object.entries(groups)) {
      for (let start = 0; start < entries.length; start += perAtlas) {
        const batch = entries.slice(start, start + perAtlas)
        const { data, items } = await page.evaluate(async ({ batch, columns }) => {
          const { renderTemplatePreview } = await import('/src/lab/leafer/scenePreview.ts')
          const atlas = document.createElement('canvas')
          const cellWidth = Math.max(...batch.map(entry => entry.width))
          const cellHeight = Math.max(...batch.map(entry => entry.height))
          atlas.width = Math.min(columns, batch.length) * cellWidth
          atlas.height = Math.ceil(batch.length / columns) * cellHeight
          const context = atlas.getContext('2d')
          const items = {}
          for (const [index, entry] of batch.entries()) {
            const { id, width, height, color } = entry
            const x = (index % columns) * cellWidth, y = Math.floor(index / columns) * cellHeight
            const bitmap = await createImageBitmap(await renderTemplatePreview(id, width, height, color))
            try { context.drawImage(bitmap, x, y) } finally { bitmap.close() }
            items[id + ':' + color] = { x, y, width, height }
          }
          return { data: atlas.toDataURL('image/png').split(',')[1], items }
        }, { batch, columns })
        const name = group + '-' + (start / perAtlas + 1)
        await writeFile(resolve(output, name + '.png'), Buffer.from(data, 'base64'))
        outputFiles.add(name + '.webp')
        for (const [key, area] of Object.entries(items)) previews[key] = { file: name + '.webp', ...area }
      }
      console.log(group + ' ' + entries.length)
    }
    execFileSync(process.env.PYTHON || 'python', [resolve(root, 'tools/optimize-template-previews.py'), output], { stdio: 'inherit' })
    for (const name of await readdir(output)) {
      if (/^[a-z0-9-]+\.webp$/.test(name) && !outputFiles.has(name)) await unlink(resolve(output, name))
    }
    await writeFile(resolve(output, 'manifest.json'), '{\n' + Object.entries(previews).map(([id, area]) => '  ' + JSON.stringify(id) + ': ' + JSON.stringify(area)).join(',\n') + '\n}\n')
    console.log('Generated ' + Object.keys(previews).length + ' thumbnails in ' + outputFiles.size + ' atlases')
  } finally { await browser.close() }
} finally { await server.close() }
