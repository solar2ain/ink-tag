import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseDocument } from '../../packages/inktag-editor-core/src/index'

test.use({ locale: 'zh-CN' })

test.beforeEach(async ({ page }) => {
  // Onboarding has its own suite; these cases exercise an established editor session.
  await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
})

async function savePage(page: Page) {
  await page.getByRole('button', { name: '保存作品', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '保存作品' })
  await dialog.getByRole('button', { name: '保存页面', exact: true }).click()
  await expect(dialog).toHaveCount(0)
}

async function libraryRecords(page: Page, table: 'pages' | 'templates') {
  return page.evaluate(async table => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('inktag-webui'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<Array<{ id: string; name: string; kind: string; document: string }>>((resolve, reject) => {
        const request = database.transaction(table).objectStore(table).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
      })
    } finally { database.close() }
  }, table)
}

test('keeps four-color checklist boxes red in preview and in the matched send codec', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?screen-fixture=huawei-a11#/create/canvas/blank?width=768&height=552&color=3&pageMode=static')
  await page.locator('.control-library').getByRole('button', { name: '待办事项', exact: true }).click()
  const panel = page.locator('#canvas-mobile-properties')
  const height = panel.getByRole('spinbutton', { name: '高度' })
  await height.fill('87')
  await height.press('Enter')
  const x = Number(await panel.getByRole('spinbutton', { name: 'X', exact: true }).inputValue())
  const y = Number(await panel.getByRole('spinbutton', { name: 'Y', exact: true }).inputValue())

  await page.getByRole('toolbar', { name: '待办事项快捷操作' }).getByRole('button', { name: '编辑格子', exact: true }).click()
  await page.getByRole('textbox', { name: '单元格内容' }).press('Escape')
  await panel.getByRole('button', { name: '标为完成' }).click()

  const preview = async (matched: boolean) => {
    await page.getByRole('button', { name: '设备效果预览', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '设备效果预览' })
    await expect(dialog.getByRole('status')).toHaveText(matched ? '已按当前设备屏幕配置处理并还原' : '按画板色板模拟，未匹配设备屏幕配置')
    const samples = await dialog.getByLabel('屏幕像素预览').evaluate((element, { x, y }) => {
      const context = (element as HTMLCanvasElement).getContext('2d')!
      const reds = '220,48,38'
      return [0, 29, 58].map(row => {
        const pixels = context.getImageData(x + 4, y + row + 3, 24, 24).data
        const rgb = Array.from({ length: 576 }, (_, i) => pixels.subarray(i * 4, i * 4 + 3).join(','))
        return {
          redTop: rgb.slice(0, 24).every(pixel => pixel === reds),
          redBottom: rgb.slice(-24).every(pixel => pixel === reds),
          redCenter: rgb.filter(pixel => pixel === reds).length,
          colors: [...new Set(rgb)].sort(),
        }
      })
    }, { x, y })
    for (const box of samples) expect(box).toMatchObject({ redTop: true, redBottom: true, colors: ['220,48,38', '236,235,231'] })
    expect(samples[0].redCenter).toBeGreaterThan(samples[1].redCenter)
    await dialog.press('Escape')
  }
  await preview(false)
  await page.getByRole('button', { name: /^(打开浏览器记住的设备|连接其他设备)$/ }).click()
  await page.getByRole('button', { name: /选择附近设备/ }).click()
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  await preview(true)
})

test('edits all checklist and list rows from the whole-control toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/create/canvas/blank?width=400&height=300&color=3&pageMode=static')
  const library = page.locator('.control-library')
  for (const name of ['待办事项', '列表']) {
    await library.getByRole('button', { name, exact: true }).click()
    const whole = page.getByRole('toolbar', { name: name + '快捷操作' })
    await expect(whole.getByRole('button', {name: '整体属性', exact: true})).toHaveCount(0)
    await whole.getByRole('button', { name: '编辑格子', exact: true }).click()
    await page.getByRole('textbox', { name: '单元格内容' }).press('Escape')
    const cell = page.getByRole('region', { name: '单元格样式' })
    await cell.getByLabel('文字颜色', { exact: true }).selectOption('#ebc219')
    await cell.getByRole('button', { name: '选整个控件' }).click()
    await expect(whole.getByLabel('文字颜色', { exact: true })).toHaveValue('')
    await whole.getByLabel('文字颜色', { exact: true }).selectOption('#dc3026')
    await whole.getByLabel('背景填充', { exact: true }).selectOption('#ebc219')
    await whole.getByLabel('选中文字字号').selectOption('18')
    await whole.getByRole('button', { name: '加粗文字' }).click()
  }
  await library.getByRole('button', { name: '表格', exact: true }).click()
  const table = page.getByRole('toolbar', { name: '整张表格快捷操作' })
  await expect(table.getByRole('button', { name: '整体属性', exact: true })).toHaveCount(0)
  await expect(table.getByLabel('整表背景')).toBeVisible()
  await expect(table.getByLabel('整表线条')).toBeVisible()
  await table.getByLabel('文字颜色', { exact: true }).selectOption('#dc3026')
  await savePage(page)
  const [record] = await libraryRecords(page, 'pages')
  const doc = parseDocument(record.document)
  expect(doc.widgets.find(widget => widget.kind === 'table')?.cells.flat().map(cell => cell.style?.color)).toEqual(Array(9).fill('#dc3026'))
  const widgets = doc.widgets.filter(widget => widget.kind === 'todo' || widget.kind === 'list')
  expect(widgets).toHaveLength(2)
  const style = { color: '#dc3026', background: '#ebc219', fontSize: 18, bold: true }
  for (const widget of widgets) {
    expect(widget.style).toMatchObject(style)
    expect(widget.cells).toHaveLength(3)
    for (const [cell] of widget.cells) expect(cell.style).toMatchObject(style)
  }
})

test('keeps the inline editor rules and text at the same automatic or fixed spacing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/create/canvas/blank?width=768&height=552&color=3&pageMode=static')
  await page.locator('.control-library').getByRole('button', { name: '文本框', exact: true }).click()
  const properties = page.locator('#canvas-mobile-properties')
  await properties.getByRole('textbox', { name: '富文本内容' }).fill('第一行\n第一行\n第一行')
  await properties.getByRole('button', { name: '横线纸', exact: true }).click()
  const fontSize = properties.getByLabel('选中文字字号')
  const spacing = properties.getByRole('spinbutton', { name: '行间距' })
  await expect(spacing).toHaveValue('48')

  const editor = page.getByRole('textbox', { name: '画布文字编辑' })
  const expectSpacing = async (pitch: number) => {
    await page.getByRole('button', { name: '编辑文字', exact: true }).click()
    await expect(editor).toHaveCSS('line-height', pitch + 'px')
    await expect(editor).toHaveCSS('background-size', '100% ' + pitch + 'px')
    const positions = await editor.evaluate(element => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const rows: number[] = []
      let node: Node | null
      while ((node = walker.nextNode())) {
        for (const match of (node.textContent ?? '').matchAll(/第/g)) {
          const range = document.createRange()
          range.setStart(node, match.index)
          range.setEnd(node, match.index + 1)
          rows.push(range.getBoundingClientRect().top)
        }
      }
      return rows
    })
    expect(positions).toHaveLength(3)
    expect(positions[1] - positions[0]).toBeCloseTo(pitch)
    expect(positions[2] - positions[1]).toBeCloseTo(pitch)
    await editor.press('Escape')
  }

  await fontSize.selectOption('36')
  await expectSpacing(72)
  await spacing.fill('40')
  await spacing.press('Tab')
  await expectSpacing(40)
})

test('keeps mobile inline text and ruled lines at the canvas zoom and alignment', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/create/canvas/blank?width=768&height=552&pageMode=static')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('添加文本框').click()
  await button('编辑所选图层').click()
  const properties = page.locator('#canvas-mobile-properties')
  await properties.getByRole('textbox', { name: '富文本内容' }).fill('第一行\n第二行')
  const geometry = properties.locator('.geometry-panel')
  const originalWidth = Number(await geometry.getByLabel('宽度', { exact: true }).inputValue())
  const height = geometry.getByLabel('高度', { exact: true })
  await height.fill('180')
  await height.press('Enter')
  await button('关闭编辑面板').click()

  const editor = page.getByRole('textbox', { name: '画布文字编辑' })
  for (const ruled of [false, true]) {
    if (ruled) {
      await button('编辑所选图层').click()
      await properties.getByRole('button', { name: '横线纸', exact: true }).click()
      await button('关闭编辑面板').click()
    }
    for (const [label, align] of [['左对齐','left'],['居中','center'],['右对齐','right']]) {
      await page.getByRole('region', { name: '文字样式', exact: true }).getByRole('button', { name: label, exact: true }).click()
      await button('编辑文字').click()
      await expect(editor).toHaveCSS('text-align', align)
      const box = await editor.evaluate(element => {
        const rect = element.getBoundingClientRect()
        const zoomedWidth = element.closest('.cell-editor')!.getBoundingClientRect().width
        const style = getComputedStyle(element)
        const span = element.querySelector('span')!
        const range = document.createRange()
        range.setStart(span.firstChild!, 0)
        range.setEnd(span.firstChild!, 3)
        const content = range.getBoundingClientRect()
        return { zoomedWidth, font: parseFloat(getComputedStyle(span).fontSize), line: parseFloat(style.lineHeight),
          rule: parseFloat(style.backgroundSize.split(' ')[1] ?? ''), left: content.left - rect.left, right: rect.right - content.right }
      })
      const zoom = box.zoomedWidth / originalWidth
      expect(zoom).toBeLessThan(0.8)
      expect(box.font).toBeCloseTo(24 * zoom, 1)
      expect(box.line).toBeCloseTo(48 * zoom, 1)
      if (ruled) expect(box.rule).toBeCloseTo(box.line, 1)
      if (align === 'left') expect(box.left).toBeLessThan(box.right)
      if (align === 'center') expect(Math.abs(box.left - box.right)).toBeLessThan(2)
      if (align === 'right') expect(box.right).toBeLessThan(box.left)
      await editor.press('Escape')
    }
  }
})

test('shows native color emoji in static text and dithers it for a four-color screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/create/canvas/blank?width=400&height=300&color=3&pageMode=static')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('添加文本框').click()
  await button('编辑文字').click()
  const editor = page.getByRole('textbox', { name: '画布文字编辑' })
  await editor.fill('😀🍎💜')
  await expect(editor.locator('span')).toHaveCSS('font-family', /Segoe UI Emoji/)
  await editor.press('Escape')

  const pixels = page.locator('.canvas-host canvas').first()
  await expect.poll(() => pixels.evaluate(element => {
    const canvas = element as HTMLCanvasElement
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 200 && data[i + 2] > data[i] + 15 && data[i] > data[i + 1] + 20) return true
    }
    return false
  })).toBe(true)

  await button('设备效果预览').click()
  const preview = page.getByRole('dialog', { name: '设备效果预览' }).getByLabel('屏幕像素预览')
  await expect.poll(() => preview.evaluate(element => {
    const canvas = element as HTMLCanvasElement
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    const colors = new Set<string>()
    for (let i = 0; i < data.length; i += 4) colors.add(data.subarray(i, i + 3).join(','))
    return [...colors].sort()
  })).toEqual(['0,0,0', '220,48,38', '235,194,25', '236,235,231'])
})

test('reveals bottom-of-canvas text when the phone keyboard reduces the visible viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const viewport = new EventTarget()
    let height = window.innerHeight
    Object.defineProperties(viewport, { height: { get: () => height }, offsetTop: { value: 0 } })
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
    window.addEventListener('resize-test-visual-viewport', event => {
      height = (event as CustomEvent<number>).detail
      viewport.dispatchEvent(new Event('resize'))
    })
  })
  await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=static')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('添加文本框').click()
  await button('编辑所选图层').click()
  const geometry = page.locator('#canvas-mobile-properties .geometry-panel')
  const y = geometry.getByLabel('Y', { exact: true })
  await y.fill('220')
  await y.press('Enter')
  await button('关闭编辑面板').click()
  await button('编辑文字').click()

  const editor = page.getByRole('textbox', { name: '画布文字编辑' })
  await expect(editor).toBeFocused()
  const before = (await page.locator('.cell-editor').boundingBox())!
  expect(before.y + before.height).toBeGreaterThan(430)
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('resize-test-visual-viewport', { detail: 430 })))
  await expect.poll(async () => {
    const box = (await page.locator('.cell-editor').boundingBox())!
    return Math.round(box.y + box.height)
  }).toBeLessThanOrEqual(419)
  const after = (await page.locator('.cell-editor').boundingBox())!
  expect(after.width).toBeCloseTo(before.width)
  expect(after.height).toBeCloseTo(before.height)
  await expect(editor).toBeFocused()
})

test('can choose portrait for an offline blank canvas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/create')
  await page.getByRole('button', { name: '新建页面', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建页面' })
  await dialog.getByRole('button', { name: '竖版', exact: true }).click()
  await expect(dialog.getByLabel('画板宽度')).toHaveValue('300')
  await expect(dialog.getByLabel('画板高度')).toHaveValue('400')
  await dialog.getByRole('button', { name: '创建页面', exact: true }).click()
  await expect(page).toHaveURL(/width=300&height=400/)
  const zoom = page.getByRole('group', { name: '缩放', exact: true })
  await expect(zoom.getByRole('button').last()).toHaveAccessibleName('切换为横版')
})

for (const reading of ['oriented','legacy']) test('creates, previews and sends an A1.1 portrait canvas with ' + reading + ' firmware', async ({ page }, testInfo) => {
  test.setTimeout(45_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?screen-fixture=huawei-a11&reading-fixture=' + reading + '#/create')
  await page.getByRole('button', { name: /^(打开浏览器记住的设备|连接其他设备)$/ }).click()
  await page.getByRole('button', { name: /选择附近设备/ }).click()
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  if (reading === 'oriented') await page.setViewportSize({ width: 390, height: 844 })

  await page.getByRole('button', { name: '新建页面', exact: true }).click()
  const blank = page.getByRole('dialog', { name: '新建页面' })
  await blank.getByRole('button', { name: '竖版', exact: true }).click()
  await expect(blank).toContainText('552 × 768')
  await blank.getByRole('button', { name: '创建页面', exact: true }).click()
  await expect(page.getByLabel('创作画板')).toBeVisible()
  await expect(page.getByRole('dialog', { name: '切换画板尺寸？' })).toHaveCount(0)

  const preview = async (width: number, height: number, oldBadge: boolean) => {
    await page.getByRole('button', { name: '设备效果预览', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '设备效果预览' })
    const canvas = dialog.getByLabel('屏幕像素预览')
    await expect(dialog.getByRole('status')).toHaveText('已按当前设备屏幕配置处理并还原')
    await expect(canvas).toHaveAttribute('width', String(width))
    await expect(canvas).toHaveAttribute('height', String(height))
    const pixelBounds = await canvas.evaluate(element => {
      const canvas = element as HTMLCanvasElement
      const rgba = canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data
      let minX = canvas.width, minY = canvas.height
      for (let p = 0; p < rgba.length; p += 4) {
        if (rgba[p] !== 220 || rgba[p + 1] !== 48 || rgba[p + 2] !== 38) continue
        minX = Math.min(minX, (p / 4) % canvas.width)
        minY = Math.min(minY, Math.floor(p / 4 / canvas.width))
      }
      return [minX, minY]
    })
    expect(pixelBounds[0]).toBeGreaterThan(width - 160)
    if (oldBadge) expect(pixelBounds[1]).toBeLessThan(100)
    else expect(pixelBounds[1]).toBeGreaterThan(height - 50)
    await dialog.screenshot({ path: testInfo.outputPath(`device-effect-${reading}-${width}x${height}.png`) })
    await dialog.press('Escape')
  }
  const send = async (quarterTurns: number) => {
    await page.getByRole('button', { name: '蓝牙发送', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '发送页面' })
    if (reading === 'legacy') await expect(dialog).toContainText('当前固件的 InkTag 标识仍按设备屏幕方向显示')
    await dialog.getByRole('button', { name: '开始发送', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(await page.evaluate(() => (window as any).__inktagCanvasTransfer)).toEqual({
      quarterTurns, total: 115200, written: 115200, committed: true,
    })
  }
  await preview(552,768,reading === 'legacy')
  await send(reading === 'oriented' ? 1 : 0)
  if (reading === 'oriented') {
    await page.getByRole('button', { name: '切换为横版' }).click()
    await expect(page.locator('.native-template-title')).toContainText('768 × 552')
    await expect(page.getByRole('dialog', { name: '切换画板尺寸？' })).toHaveCount(0)
    await preview(768,552,false)
    await send(0)
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await expect(page.locator('.native-template-title')).toContainText('552 × 768')
  }
})

test('uses the visible Huawei A1.1 area for templates and new connected canvases', async ({ page }) => {
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?screen-fixture=huawei-a11#/create')
  const resolution = page.getByLabel('模板分辨率')
  await page.getByLabel('屏幕 Profile').selectOption('huawei_398_a11')
  await expect(resolution).toHaveValue('768x552')
  await expect(resolution.locator('option[value="768x600"]')).toHaveCount(0)
  await page.locator('.template-card').first().click()
  await expect(page).toHaveURL(/width=768&height=552/)
  await page.getByRole('link', { name: '返回模板' }).click()
  await page.getByRole('button', { name: /^(打开浏览器记住的设备|连接其他设备)$/ }).click()
  await page.getByRole('button', { name: /选择附近设备/ }).click()
  await expect(resolution).toHaveValue('768x552')
  await page.getByRole('button', { name: '新建页面', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建页面' })
  await expect(dialog).toContainText('768 × 552')
  await dialog.getByRole('button', { name: '创建页面', exact: true }).click()
  await expect(page).toHaveURL(/width=768&height=552/)
  await expect(page.getByLabel('创作画板')).toBeVisible()
  await expect(page.getByRole('dialog', { name: '切换画板尺寸？' })).toHaveCount(0)
})

for (const width of [1280, 320]) test(`static page shares named slot sending with the picture page at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?image-fixture=1&fixed-slots=15#/create/canvas/blank?width=400&height=300&pageMode=static')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15000 })
  if (width === 1280) {
    await expect(page.locator('.device-bar')).toBeVisible()
  } else {
    await expect(page.locator('.device-bar')).toBeHidden()
  }
  const trigger = page.getByRole('button', { name: '蓝牙发送', exact: true })
  await trigger.click()
  if (width === 1280) await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  const dialog = page.getByRole('dialog', { name: '发送页面', exact: true })
  await dialog.getByRole('radio', { name: /保存到图槽/ }).check()
  await expect(dialog.getByRole('option')).toHaveCount(15)
  await expect(dialog.getByLabel('图片名称', { exact: true })).toHaveValue('空白页面')
  await dialog.getByRole('option', { name: '槽 8，已使用，课程表', exact: true }).click()
  await expect(dialog).toContainText('将替换槽 8')
  await expect(dialog).toContainText('写入中断可能丢失旧图片')
  await dialog.getByRole('option', { name: '槽 3，空槽', exact: true }).click()
  await dialog.getByLabel('图片名称', { exact: true }).fill('课程表')
  await expect(dialog.getByRole('button', { name: '开始发送', exact: true })).toBeDisabled()
  await dialog.getByLabel('图片名称', { exact: true }).fill('桌面课表')
  await expect(dialog.getByRole('button', { name: '开始发送', exact: true })).toBeEnabled()
  await dialog.getByRole('checkbox', { name: /保存后刷新屏幕/ }).uncheck()
  await expect(dialog).toContainText('不会修改 NFC 配置')
  const bounds = (await dialog.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
  expect(bounds.y).toBeGreaterThanOrEqual(0)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(800)
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  const slots = dialog.getByRole('listbox', { name: '选择保存图槽' })
  expect(await slots.evaluate(element => getComputedStyle(element).display)).toBe('grid')
  await page.screenshot({ path: `../.local/test-results/canvas-send-slots-${width}-20261018.png` })
  await dialog.getByRole('radio', { name: /仅显示一次/ }).check()
  await expect(dialog.getByLabel('图片名称', { exact: true })).toHaveCount(0)
  await dialog.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  // Opening/cancelling the chooser is not an upload or an NFC settings write.
  expect(await page.evaluate(() => (window as any).__inktagImageCommands)).not.toContain(0x10)
  await savePage(page)
  await page.goto('/?image-fixture=1&fixed-slots=15#/library?tab=pages')
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  const card = page.locator('.page-resource')
  await card.getByRole('button', { name: '发送并保存到设备槽', exact: true }).click()
  await expect(dialog.getByRole('listbox', { name: '选择保存图槽' })).toBeVisible()
  await expect(dialog.getByLabel('图片名称', { exact: true })).toHaveValue('空白页面')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await card.getByRole('button', { name: '发送到屏幕', exact: true }).click()
  await expect(dialog.getByRole('radio', { name: /仅显示一次/ })).toBeChecked()
})

for (const width of [1440, 390]) test(`connecting offers an undoable centered canvas resize before sending at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?image-fixture=1&screen-fixture=larger-canvas#/create/canvas/blank?width=400&height=300&pageMode=static')
  await expect(page.getByLabel('创作画板')).toBeVisible()
  if (width > 768) {
    await page.locator('.control-library').getByRole('button', { name: '文本框', exact: true }).click()
    await page.getByRole('button', { name: /^(打开浏览器记住的设备|连接其他设备)$/ }).click()
    await page.getByRole('button', { name: /选择附近设备/ }).click()
    await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  } else {
    await page.getByRole('button', { name: '添加文本框', exact: true }).click()
    await page.locator('.leafer-lab').getByRole('button', { name: '蓝牙发送', exact: true }).click()
  }

  const title = page.locator('.native-template-title')
  const send = page.getByRole('button', { name: '蓝牙发送', exact: true })
  const dialog = page.getByRole('dialog', { name: '发送页面', exact: true })
  const size = page.getByRole('dialog', { name: '切换画板尺寸？' })
  await expect(size).toContainText('设备屏幕为 640 × 480，当前画板为 400 × 300')
  expect(await size.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await expect(dialog).toHaveCount(0)
  await size.getByRole('button', { name: '切换到设备尺寸' }).click()
  await expect(title).toContainText('640 × 480')
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(title).toContainText('400 × 300')
  await send.click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: '切换到设备尺寸' })).toHaveCount(0)
  await expect(size).toHaveCount(0)
  await dialog.getByRole('button', { name: '取消' }).click()
  await page.getByRole('button', { name: '重做', exact: true }).click()
  await expect(title).toContainText('640 × 480')
  await savePage(page)
  const documents = await libraryRecords(page, 'pages')
  expect(documents).toHaveLength(1)
  const doc = parseDocument(documents[0].document)
  expect(doc).toMatchObject({ width: 640, height: 480 })
  expect(doc.widgets[0]).toMatchObject({ x: 200, y: 215, width: 240, height: 32 })
})

test('keeping the canvas on a phone leaves the send dialog focused on sending', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?image-fixture=1&screen-fixture=larger-canvas#/create/canvas/blank?width=400&height=300')
  const send = page.getByRole('button', { name: '蓝牙发送', exact: true })
  await send.click()
  const size = page.getByRole('dialog', { name: '切换画板尺寸？' })
  await size.getByRole('button', { name: '保持原画板' }).click()
  await expect(page.locator('.native-template-title')).toContainText('400 × 300')
  await send.click()
  await expect(page.getByRole('dialog', { name: '发送页面', exact: true })).toBeVisible()
  await expect(size).toHaveCount(0)
})

test('text, tables and images show only the intended canvas actions', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/create/canvas/blank?width=400&height=300')
  const stage = page.getByLabel('创作画板')
  const library = page.locator('.control-library')
  await expect(stage).toBeVisible()
  await page.getByRole('button', { name: '原始大小' }).click()
  const box = (await stage.boundingBox())!
  const x = box.x + (box.width - 400) / 2, y = box.y + (box.height - 300) / 2

  await library.getByRole('button', { name: '文字', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.mouse.move(x + 200, y + 141)
  await page.mouse.down()
  await expect(page.locator('.canvas-widget-actions')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.getByRole('region', { name: '文字样式' })).toBeVisible()
  await page.mouse.move(x + 200, y + 141)
  await page.mouse.down()
  await page.mouse.move(x + 225, y + 151, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('region', { name: '文字样式' })).toBeVisible()
  await expect(page.locator('.canvas-widget-actions')).toHaveCount(0)

  await library.getByRole('button', { name: '表格', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.mouse.click(x + 81, y + 141)
  const table = page.getByRole('toolbar', { name: '整张表格快捷操作' })
  await expect(table.getByLabel('整表背景')).toBeVisible()
  await expect(table.getByRole('button', { name: '＋列' })).toBeVisible()
  await page.mouse.click(x + 100, y + 141)
  const cell = page.getByRole('region', { name: '单元格样式' })
  await expect(cell).toBeVisible()
  await cell.getByRole('button', { name: '选中整张表格' }).click()
  await expect(table).toBeVisible()

  await library.getByRole('button', { name: '图片框', exact: true }).click()
  await page.keyboard.press('Escape')
  const first = page.waitForEvent('filechooser')
  await page.mouse.click(x + 200, y + 141)
  await first
  await expect(page.getByRole('toolbar', { name: '图片框快捷操作' }).getByRole('button', { name: '添加图片' })).toBeVisible()
  await page.locator('.canvas-image-controls').getByLabel('图片抖动算法').selectOption('auto')
  await page.getByRole('button', { name: '增大图片对比度' }).click()
  await expect(page.getByRole('slider', { name: '图片对比度' })).toHaveValue('1.1')
  const second = page.waitForEvent('filechooser')
  await page.mouse.dblclick(x + 143, y + 115)
  await second
})

test.describe('compact creation controls on touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a small screen note starts at two rows and image settings fit the phone', async ({ page }) => {
    await page.goto('/#/create/canvas/todo-focus-152x152?width=152&height=152')
    await page.getByRole('button', { name: '打开编辑面板' }).click()
    await page.getByRole('button', { name: '随手记内容', exact: true }).click()
    await page.getByRole('tab', { name: '属性', exact: true }).click()
    await expect(page.getByLabel('画布显示行数')).toHaveText(/^2 \/ \d+ 行$/)

    await page.goto('/#/create/canvas/blank?width=400&height=300')
    await page.getByRole('button', { name: '添加图片框' }).tap()
    const stage = page.getByLabel('创作画板')
    await page.getByRole('button', { name: '原始大小' }).tap()
    const box = (await stage.boundingBox())!
    const chooser = page.waitForEvent('filechooser')
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2 - 9)
    await chooser
    const settings = page.locator('.canvas-image-controls')
    await expect(settings.getByLabel('图片抖动算法')).toBeVisible()
    expect(await settings.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  })
})

test('a mobile template hides the device bar and fills the space above bottom navigation', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 })
    await page.goto('/#/create')
    const card = page.locator('.template-card').last()
    await card.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    const deviceBar = page.locator('.device-bar')
    await expect(deviceBar).toBeVisible()
    await card.click()
    await expect(page.getByLabel('创作画板')).toBeVisible()
    await expect(deviceBar).toBeHidden()
    const toolbar = page.getByRole('navigation', { name: '画板工具栏' })
    await expect(toolbar.getByRole('button', { name: '撤销', exact: true })).toBeVisible()
    await expect(toolbar.getByRole('button', { name: '重做', exact: true })).toBeVisible()
    const zoom = toolbar.getByRole('group', { name: '缩放' })
    const primary = toolbar.locator('.lab-toolbar-primary')
    expect(await primary.evaluate(row => row.scrollWidth <= row.clientWidth)).toBe(true)
    const zoomBox = (await zoom.boundingBox())!
    const historyBox = (await toolbar.getByRole('group', { name: '编辑历史' }).boundingBox())!
    expect(Math.abs(zoomBox.y + zoomBox.height / 2 - historyBox.y - historyBox.height / 2)).toBeLessThan(2)
    const reset = zoom.getByRole('button', { name: '原始大小' })
    await reset.click()
    await expect(reset).toHaveText('100%')
    await zoom.getByRole('button', { name: '放大视图' }).click()
    await expect(reset).toHaveText('120%')
    await zoom.getByRole('button', { name: '缩小视图' }).click()
    await expect(reset).toHaveText('100%')
    await expect(page.locator('.leafer-lab > header').getByRole('button', { name: '撤销', exact: true })).toHaveCount(0)
    expect(await toolbar.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await expect.poll(() => page.evaluate(() => {
      const editor = document.querySelector('.leafer-embedded')!.getBoundingClientRect()
      const nav = document.querySelector('.bottom-nav')!.getBoundingClientRect()
      const root = document.scrollingElement!
      return { top: editor.top, bottom: nav.top - editor.bottom,
        scroll: window.scrollY, overflow: root.scrollHeight - root.clientHeight }
    })).toEqual({ top: 0, bottom: 0, scroll: 0, overflow: 0 })
    await page.getByRole('link', { name: '返回模板', exact: true }).click()
    await expect(deviceBar).toBeVisible()
    await expect(card).toBeVisible()
    await card.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  }
})

test('the built-in gallery shows its first six thumbnails without loading the editor renderer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const renderer = /\/(?:scenePreview(?:\.ts|[-.])|imageRaster[-.])/
  const loaded: string[] = []
  page.on('request', request => { if (renderer.test(new URL(request.url()).pathname)) loaded.push(request.url()) })
  await page.goto('/#/create')
  await expect(page.locator('.template-card canvas[data-preview-ready="baked"]')).toHaveCount(6)
  expect(loaded).toHaveLength(0)
  await page.locator('.template-card').first().click()
  await expect(page.getByLabel('创作画板')).toBeVisible()
})

for (const start of ['dashboard', 'creation list']) test(`the ${start} waits for idle time before caching the editor and default fonts`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const pending = new Map<number, IdleRequestCallback>()
    let nextId = 0
    window.requestIdleCallback = callback => { pending.set(++nextId, callback); return nextId }
    window.cancelIdleCallback = id => { pending.delete(id) }
    Object.assign(window, { creationIdle: {
      queued: () => pending.size,
      run: () => {
        const [id, callback] = pending.entries().next().value!
        pending.delete(id)
        callback({ timeRemaining: () => 50, didTimeout: false })
      },
    } })
  })
  type IdleHarness = Window & { creationIdle: { queued: () => number; run: () => void } }
  const requested: string[] = []
  page.on('request', request => requested.push(new URL(request.url()).pathname))
  await page.goto(start === 'dashboard' ? '/#/' : '/#/create')
  await expect(page.getByRole('heading', { name: start === 'dashboard' ? '工作台' : '创作', exact: true })).toBeVisible()
  const editor = /\/LeaferEditorPage-[^/]+\.js$/
  const primary = /\/pixelBody-[^/]+\.js$/
  const secondary = /\/pixelFusion-[^/]+\.js$/
  await page.waitForFunction(() => (window as IdleHarness).creationIdle.queued() > 0)
  expect(requested.filter(url => [editor, primary, secondary].some(module => module.test(url)))).toHaveLength(0)
  const initialResponses = [editor, primary].map(module => page.waitForResponse(response => module.test(new URL(response.url()).pathname)))
  await page.evaluate(() => (window as IdleHarness).creationIdle.run())
  expect((await Promise.all(initialResponses)).every(response => response.ok())).toBe(true)
  expect(requested.some(url => secondary.test(url))).toBe(false)
  if (start === 'dashboard') await page.getByRole('link', { name: '全部模板', exact: true }).click()

  await expect.poll(() => page.evaluate(() => (window as IdleHarness).creationIdle.queued())).toBe(1)
  const fetched = page.waitForResponse(response => secondary.test(new URL(response.url()).pathname))
  await page.evaluate(() => (window as IdleHarness).creationIdle.run())
  expect((await fetched).ok()).toBe(true)
  await page.locator('.template-card').first().click()
  await expect(page.getByLabel('创作画板')).toBeVisible()

  await page.evaluate(() => {
    location.hash = '#/create'
  })
  await page.locator('.template-card').first().waitFor()
  const sawLoader = await page.evaluate(async () => {
    let shown = false
    const observer = new MutationObserver(() => {
      shown ||= Boolean(document.querySelector('.route-loading'))
    })
    observer.observe(document.body, { childList: true, subtree: true })
    document.querySelector<HTMLButtonElement>('.template-card')!.click()
    try {
      while (!document.querySelector('.canvas-host canvas')) {
        await new Promise(resolve => requestAnimationFrame(resolve))
      }
      return shown
    } finally {
      observer.disconnect()
    }
  })
  expect(sawLoader).toBe(false)
})

test('a cold mobile template uses the selected font and displays the fitted canvas on its first frame', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  const fontAsset = (name: string) => new RegExp(`(?:/${name}-[^/]+\\.js|/inktag-default-creation-font/${name})(?:\\?|$)`)
  const fusion = fontAsset('pixelFusion'), body = fontAsset('pixelBody')
  let requestedFusion = false
  page.on('request', request => { if (fusion.test(request.url())) requestedFusion = true })
  let releaseFont!: () => void
  const fontGate = new Promise<void>(resolve => { releaseFont = resolve })
  await page.route(body, async route => { await fontGate; await route.continue() })
  try {
    await page.goto('/#/create')
    await page.getByRole('button', { name: '课表', exact: true }).click()
    await page.getByLabel('模板分辨率').selectOption('400x300')
    const pendingFont = page.waitForRequest(body)
    await page.locator('.template-card').first().click()
    await pendingFont
    await expect(page.getByText('正在准备画板')).toBeVisible()
    await expect(page.locator('.canvas-host canvas')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '下载 PNG' })).toBeDisabled()
  } finally { releaseFont() }
  const stage = page.locator('.leafer-lab .stage')
  await expect(page.getByLabel('创作画板').locator('canvas').first()).toBeVisible()
  const bounds = (await stage.boundingBox())!
  const expected = Math.round(Math.min(1, (bounds.width - 20) / 400, (bounds.height - 20) / 300) * 100)
  await expect(page.getByRole('button', { name: '原始大小' })).toHaveText(`${expected}%`)
  expect(requestedFusion).toBe(false)
})

test('shift-click toggles canvas selection and draws only the outside bounds', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/#/create/canvas/todo-focus?width=400&height=300')
  const stage = page.getByLabel('创作画板')
  await expect(stage.locator('canvas').first()).toBeVisible()
  await page.getByRole('button', { name: '原始大小' }).click()
  const box = (await stage.boundingBox())!
  const origin = { x: (box.width - 400) / 2, y: (box.height - 300) / 2 }
  await stage.click({ position: { x: origin.x + 50, y: origin.y + 30 } })
  const selected = page.locator('.layer-select[aria-pressed="true"]')
  await expect(selected).toHaveCount(1)
  const styles = page.getByRole('region', { name: '文字样式', exact: true })
  await expect(styles).toBeVisible()
  await page.keyboard.down('Shift')
  await expect(styles).toBeHidden()
  await stage.click({ position: { x: origin.x + 50, y: origin.y + 95 } })
  await page.keyboard.up('Shift')
  await expect(selected).toHaveCount(2)
  await expect.poll(() => stage.locator('canvas').first().evaluate((element, origin) => {
    const canvas = element as HTMLCanvasElement
    const scale = canvas.width / canvas.getBoundingClientRect().width
    const ctx = canvas.getContext('2d')!
    const blue = (x: number, y: number) => {
      const [r, g, b] = ctx.getImageData(Math.floor((origin.x + x) * scale), Math.floor((origin.y + y) * scale), 1, 1).data
      return b - g > 25 && g - r > 20
    }
    return { outer: blue(100, 9), inner: blue(100, 34) }
  }, origin)).toEqual({ outer: true, inner: false })
  await stage.click({ modifiers: ['Shift'], position: { x: origin.x + 50, y: origin.y + 95 } })
  await expect(selected).toHaveCount(1)
})


test('focus notes on a phone add ruled rows, wrap, preserve overflow and restore the original text', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?image-fixture=1&fixed-slots=15#/create/canvas/todo-focus?width=400&height=300')
  await expect(page.getByLabel('创作画板')).toBeVisible()
  await page.getByRole('button', { name: '打开编辑面板' }).click()
  await page.getByRole('button', { name: '随手记内容', exact: true }).click()
  await page.getByRole('tab', { name: '属性', exact: true }).click()
  const field = page.getByRole('textbox', { name: '多行文本内容' })
  const lineCount = page.getByLabel('画布显示行数')
  await expect(field).toHaveValue('')
  await expect(lineCount).toHaveText(/^4 \/ \d+ 行$/)
  await page.getByRole('button', { name: '加一行' }).click()
  await expect(lineCount).toHaveText(/^5 \/ \d+ 行$/)
  await page.getByRole('button', { name: '减一行' }).click()
  await expect(lineCount).toHaveText(/^4 \/ \d+ 行$/)
  const gap = page.getByRole('spinbutton', { name: '行间距' })
  await expect(gap).toHaveValue('12')
  await expect(field).toHaveCSS('line-height', '28px')
  await gap.fill('20')
  await expect(field).toHaveCSS('line-height', '36px')
  await field.fill('第一行')
  await field.press('End')
  await field.press('Enter')
  await field.pressSequentially('第二行')
  await expect(field).toHaveValue('第一行\n第二行')
  await field.fill('试'.repeat(70))
  await expect(lineCount).not.toHaveText(/^4 \/ \d+ 行$/)
  await expect(page.getByRole('button', { name: '减一行' })).toBeDisabled()

  const body = Array.from({ length: 26 }, (_, index) => '第 ' + (index + 1) + ' 行').join('\n')
  await field.fill(body)
  await expect(page.getByText(/有 \d+ 行超出画布中的文本框/)).toBeVisible()
  await expect(page.getByRole('button', { name: '加一行' })).toBeDisabled()
  await expect(page.locator('.device-bar')).toBeHidden()
  await page.getByRole('button', { name: '蓝牙发送', exact: true }).click()
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  const send = page.getByRole('dialog', { name: '发送页面' })
  await expect(send.getByRole('note')).toContainText('设备只会显示预览中可见的内容')
  await send.getByRole('button', { name: '取消' }).click()
  await savePage(page)
  const [record] = await libraryRecords(page, 'pages')
  const note = parseDocument(record.document).widgets.find(widget => widget.noteRows !== undefined)
  expect(note?.cells[0][0].text).toBe(body)
  expect(note?.noteLineGap).toBe(20)
  await page.goto('/#/create/canvas/todo-focus?width=400&height=300&page=' + encodeURIComponent(record.id))
  await page.getByRole('button', { name: '打开编辑面板' }).click()
  await page.getByRole('button', { name: '随手记内容', exact: true }).click()
  await page.getByRole('tab', { name: '属性', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '多行文本内容' })).toHaveValue(body)
  await expect(page.getByRole('spinbutton', { name: '行间距' })).toHaveValue('20')
})


test('mobile canvas shortcuts add controls without opening the bottom panel', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 })
    await page.goto('/#/create/canvas/blank?width=' + width + '&height=300&pageMode=static')
    const stage = page.getByLabel('创作画板')
    await expect(stage).toBeVisible()
    const shortcuts = page.getByRole('group', { name: '快捷添加控件' })
    const panel = page.locator('#canvas-mobile-controls')
    const more = shortcuts.getByRole('button', { name: '更多控件', exact: true })
    await expect(shortcuts).toBeVisible()
    await expect(panel).toBeHidden()
    expect(await shortcuts.evaluate(row => row.scrollWidth <= row.clientWidth && row.clientHeight <= 46)).toBe(true)
    expect((await shortcuts.boundingBox())!.y).toBeLessThan((await stage.boundingBox())!.y)

    const pointer = page.getByRole('button', { name: '选择', exact: true })
    const pencil = page.getByRole('button', { name: '画笔', exact: true })
    const eraser = page.getByRole('button', { name: '橡皮', exact: true })
    await expect(pencil.locator('svg.lucide-pencil')).toBeVisible()
    await expect(eraser.locator('svg.lucide-eraser')).toHaveAttribute('stroke-width', '2.5')
    await pencil.click()
    await expect(page.getByLabel('自由画笔画布')).toBeVisible()
    await shortcuts.getByRole('button', { name: '添加多行文本', exact: true }).click()
    await expect(pointer).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('自由画笔画布')).toHaveCount(0)

    await eraser.click()
    await expect(page.getByLabel('橡皮擦画布')).toBeVisible()
    await shortcuts.getByRole('button', { name: '添加图片框', exact: true }).click()
    await expect(pointer).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('橡皮擦画布')).toHaveCount(0)
    await expect(panel).toBeHidden()
    await more.click()
    await expect(more).toHaveAttribute('aria-expanded', 'true')
    await expect(panel.locator('.layer-row')).toHaveCount(2)
    const qr = panel.getByRole('button', { name: '二维码', exact: true })
    await expect(qr).toBeVisible()
    expect((await qr.boundingBox())!.height).toBeLessThanOrEqual(44)
    await more.click()
    await expect(panel).toBeHidden()
  }

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByRole('group', { name: '快捷添加控件' })).toBeHidden()
  const desktopQr = page.locator('#canvas-mobile-controls').getByRole('button', { name: '二维码', exact: true })
  await expect(desktopQr).toBeVisible()
  await page.getByRole('button', { name: '平移', exact: true }).click()
  await desktopQr.click()
  await expect(page.getByRole('button', { name: '选择', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.layer-select[aria-pressed="true"]')).toHaveText('二维码')
})

test('notes are edited in place on the mobile canvas without a popup', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=static')
  const stage = page.getByLabel('创作画板')
  await stage.waitFor()
  await expect(page.getByText('选择控件或使用画笔开始创作')).toHaveCount(0)
  await expect(page.locator('.leafer-lab > footer')).toBeHidden()
  await page.getByRole('button', { name: '打开编辑面板' }).click()
  await page.locator('.control-library').getByRole('button', { name: '多行文本', exact: true }).click()
  await page.getByRole('spinbutton', { name: '行间距' }).fill('18')
  await page.getByRole('button', { name: '关闭编辑面板' }).click()
  await page.getByRole('button', { name: '适应画板' }).click()
  const box = (await stage.boundingBox())!
  const point = { x: box.width / 2, y: box.height / 2 - 10 }
  await stage.dblclick({ position: point })
  const field = page.getByRole('textbox', { name: '画布多行文本' })
  await expect(field).toBeFocused()
  await expect(page.getByRole('dialog', { name: '画布文字编辑器' })).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-resolved-theme', 'dark')
  await expect(field).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(field).toHaveCSS('color', 'rgb(25, 25, 25)')
  expect(await field.evaluate(el => parseFloat(getComputedStyle(el).paddingTop))).toBeGreaterThan(0)
  expect(await field.evaluate(el => el.closest('.stage .ruled-note-inline') !== null)).toBe(true)
  const bounds = (await field.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(box.x)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(box.x + box.width)
  await field.fill('测试')
  await field.press('End')
  await field.press('Enter')
  await field.pressSequentially('下一行')
  await expect(field).toHaveValue('测试\n下一行')
  await field.press('Escape')
  await expect(field).toHaveCount(0)
  await page.getByRole('button', { name: '编辑所选图层' }).click()
  await expect(page.getByRole('textbox', { name: '多行文本内容' })).toHaveValue('测试\n下一行')
  await expect(page.getByRole('textbox', { name: '多行文本内容' })).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.getByRole('spinbutton', { name: '行间距' })).toHaveValue('18')
})

test('an empty static page offers a reusable multiline text control', async ({ page }) => {
  await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=static')
  await page.locator('.control-library').getByRole('button', { name: '多行文本', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '多行文本内容' })).toBeVisible()
  await expect(page.getByLabel('画布显示行数')).toHaveText(/^3 \/ \d+ 行$/)
})

test('leaving a modified phone canvas offers editing, discard, or saving to My pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const editor = '/#/create/canvas/blank?width=400&height=300&pageMode=static'
  const returnToTemplates = page.getByRole('link', { name: '返回模板' })
  const dialog = page.getByRole('dialog', { name: '保存画板修改？' })
  const field = page.getByRole('textbox', { name: '多行文本内容' })
  async function addNote(text: string) {
    await page.goto(editor)
    await page.getByLabel('创作画板').waitFor()
    await page.getByRole('button', { name: '打开编辑面板' }).click()
    await page.locator('.control-library').getByRole('button', { name: '多行文本', exact: true }).click()
    await field.fill(text)
    await returnToTemplates.click()
    await expect(dialog).toBeVisible()
  }
  await addNote('暂时离不开')
  await expect(dialog.getByRole('button')).toHaveText(['继续编辑', '放弃修改', '保存并离开'])
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: '继续编辑' }).click()
  await expect(field).toHaveValue('暂时离不开')
  await returnToTemplates.click()
  await dialog.getByRole('button', { name: '放弃修改' }).click()
  await expect(page).toHaveURL(/#\/create$/)
  expect(await libraryRecords(page, 'pages')).toHaveLength(0)

  await addNote('写入页面库')
  await dialog.getByRole('button', { name: '保存并离开' }).click()
  await expect(page).toHaveURL(/#\/create$/)
  const records = await libraryRecords(page, 'pages')
  expect(records).toHaveLength(1)
  expect(parseDocument(records[0].document).widgets[0].cells[0][0].text).toBe('写入页面库')
})

test('creation has blank, template and My pages entrances without the discarded explanation', async ({ page }) => {
  await page.goto('/#/create')
  await expect(page.getByText('从模板或空白画板开始创作，保存后进入「资源 · 我的页面」继续编辑。图片素材可在画板中插入；模板本身不会被修改。')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '新建页面', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: '模板筛选' }).getByRole('button',{name:'设备',exact:true})).toHaveCount(0)
  await page.getByPlaceholder('搜索模板').fill('设备信息')
  await expect(page.locator('.template-card')).toHaveCount(0)
  await page.getByPlaceholder('搜索模板').fill('')
  await expect(page.getByRole('button', { name: '选择模板开始', exact: true })).toHaveCount(0)
  for (const width of [320, 390, 799, 800, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const title = (await page.getByRole('heading', { name: '创作', exact: true }).boundingBox())!
    const create = (await page.getByRole('button', { name: '新建页面', exact: true }).boundingBox())!
    const pages = (await page.getByRole('link', { name: '我的页面', exact: true }).boundingBox())!
    expect(create.x).toBeGreaterThan(title.x + title.width)
    expect(pages.x).toBeGreaterThan(create.x + create.width)
    expect(pages.x + pages.width).toBeLessThanOrEqual(width)
    if (width <= 799) expect(Math.abs(title.y + title.height / 2 - pages.y - pages.height / 2)).toBeLessThan(2)
    const source = (await page.getByLabel('模板来源').boundingBox())!
    const resolution = (await page.getByLabel('模板分辨率').boundingBox())!
    const search = (await page.getByPlaceholder('搜索模板').boundingBox())!
    expect(source.width).toBeLessThan(96)
    expect(source.y).toBeGreaterThan(resolution.y + resolution.height)
    expect(search.x).toBeGreaterThan(source.x + source.width)
    expect(Math.abs(source.y + source.height / 2 - search.y - search.height / 2)).toBeLessThan(2)
    expect(search.x + search.width).toBeLessThanOrEqual(width)
  }
  await page.getByLabel('模板来源').selectOption('mine')
  await expect(page.locator('.template-card')).toHaveCount(0)
  await page.getByLabel('模板来源').selectOption('all')
  await expect(page.locator('.template-card').first()).toBeVisible()
  await page.getByRole('link', { name: '我的页面', exact: true }).click()
  await expect(page).toHaveURL(/library\?tab=pages/)
  await expect(page.getByRole('region', { name: '页面筛选' })).toBeVisible()
  const importButton = page.getByRole('button', { name: '导入素材', exact: true })
  await expect(importButton).toHaveCount(0)
  await page.getByRole('button', { name: /图片素材/ }).click()
  const chooser = page.waitForEvent('filechooser')
  await importButton.click()
  await (await chooser).setFiles(fileURLToPath(new URL('../../assets/image-slots/sources/bamboo-integrity.png', import.meta.url)))
  await expect(page.getByText('bamboo-integrity.png')).toBeVisible()
  await expect(importButton).toHaveCount(1)
  await expect(page.locator('.page-header').getByRole('button', { name: '导入素材' })).toHaveCount(0)
})

test('device controls are collapsed and insert independent editable, undoable samples',async({page})=>{
  await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=dynamic')
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  const picker=page.getByRole('button',{name:'设备控件',exact:true})
  await expect(picker).toHaveAttribute('aria-expanded','false')
  await expect(page.getByRole('group',{name:'设备状态控件'})).toHaveCount(0)
  await expect(page.locator('.control-library button')).toHaveText(['日历','时钟','设备控件','图槽轮播','日期倒计时','年度进度条','文本框','图片框','表格','待办事项','列表','二维码','分割线','形状','贴纸'])
  const clockBox=await page.locator('.control-library').getByRole('button',{name:'时钟',exact:true}).boundingBox()
  const deviceBox=await picker.boundingBox()
  expect(Math.abs(deviceBox!.width-clockBox!.width)).toBeLessThan(1)
  expect(deviceBox?.height).toBe(clockBox?.height)
  await picker.click()
  await page.getByRole('group',{name:'设备状态控件'}).getByRole('button',{name:'蓝牙名称',exact:true}).click()
  await expect(picker).toHaveAttribute('aria-expanded','false')
  await expect(page.locator('.layer-select')).toHaveCount(1)
  await savePage(page)
  let [record]=await libraryRecords(page,'pages')
  expect(JSON.parse(record.document).widgets[0].cells[0][0].text).toBe('[{{bluetoothName}}]')
  await page.getByRole('button',{name:'撤销',exact:true}).click()
  await expect(page.locator('.layer-select')).toHaveCount(0)
  await page.getByRole('button',{name:'重做',exact:true}).click()
  await expect(page.locator('.layer-select')).toHaveCount(1)
  await picker.click()
  await page.getByRole('group',{name:'设备状态控件'}).getByRole('button',{name:'电池图标',exact:true}).click()
  await page.getByLabel('电池图标预览电压').fill('2300')
  await savePage(page)
  ;[record]=await libraryRecords(page,'pages')
  const widgets=JSON.parse(record.document).widgets
  expect(widgets).toHaveLength(2)
  expect(widgets[0].sample.bluetoothName).toBe('IKT_GR_3A57')
  expect(widgets[1].native.sample.voltage).toBe(2300)
})

test('device controls fit the mobile drawer and close it after choosing a control',async({page})=>{
  await page.setViewportSize({width:320,height:740})
  await page.goto('/#/create/canvas/blank?width=200&height=200&pageMode=dynamic')
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  await page.getByRole('button',{name:'打开编辑面板',exact:true}).click()
  await page.getByRole('button',{name:'设备控件',exact:true}).click()
  const controls=page.getByRole('group',{name:'设备状态控件'})
  await expect(controls.getByRole('button')).toHaveCount(6)
  expect(await controls.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
  await controls.getByRole('button',{name:'电池电压',exact:true}).click()
  await expect(page.getByRole('button',{name:'打开编辑面板',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'编辑所选图层',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'编辑所选图层',exact:true}).click()
  await expect(page.locator('.control-properties')).toContainText('电池电压')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})

test('static pages exclude runtime controls and block manually pasted device variables',async({page})=>{
  await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=static')
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  await expect(page.locator('.native-template-title span')).toContainText('静态页面')
  for(const name of ['日历','时钟','设备控件','图槽轮播']) await expect(page.locator('.control-library').getByRole('button',{name,exact:true})).toHaveCount(0)
  await page.locator('.control-library').getByRole('button',{name:'文字',exact:true}).click()
  await expect(page.getByLabel('文字预置')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'插入变量',exact:true})).toHaveCount(0)
  await page.getByRole('textbox',{name:'富文本内容',exact:true}).fill('{{temperature}}')
  await expect(page.getByRole('note')).toContainText('静态页面不能包含动态控件或变量')
  await expect(page.getByRole('button',{name:'蓝牙发送',exact:true})).toBeDisabled()
  await page.getByRole('textbox',{name:'富文本内容',exact:true}).fill('普通文字')
  await expect(page.getByRole('note')).toHaveCount(0)
  await savePage(page)
  expect(JSON.parse((await libraryRecords(page,'pages'))[0].document).pageMode).toBe('static')
})

for(const mode of ['dynamic','host-dynamic']) test(`phone creation selects ${mode} type, persists it locally and restores its controls`,async({page})=>{
  await page.setViewportSize({width:320,height:740})
  await page.goto('/#/create')
  await page.getByRole('button',{name:'新建页面',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'新建页面'})
  await dialog.getByLabel('页面类型').selectOption(mode)
  await expect(dialog.getByLabel('页面类型').locator('option')).toHaveText(['静态页面','设备动态页面','主机动态页面'])
  await expect(dialog.getByRole('note')).toContainText(mode==='dynamic'?'由设备自行渲染与刷新':'设备须在主机蓝牙范围内')
  expect(await dialog.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
  await dialog.getByRole('button',{name:'创建页面',exact:true}).click()
  await expect(page).toHaveURL(new RegExp(`pageMode=${mode}`))
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  await expect(page.getByRole('note')).toContainText(mode==='dynamic'?'日历、时钟及设备控件仅用于预览':'导出主机任务')
  await savePage(page)
  const [record]=await libraryRecords(page,'pages')
  expect(JSON.parse(record.document).pageMode).toBe(mode)
  // URL parameters cannot downgrade a saved dynamic source to a static page.
  await page.goto(`/#/create/canvas/blank?width=400&height=300&pageMode=static&page=${record.id}`)
  await expect(page.locator('.feedback-toast[role=status]')).toContainText('已打开本地页面')
  await expect(page.locator('.native-template-title span')).toContainText(mode==='dynamic'?'设备动态页面':'主机动态页面')
  await page.getByRole('button',{name:'画笔',exact:true}).click()
  await page.getByRole('button',{name:'打开编辑面板',exact:true}).click()
  if (mode==='dynamic') {
    await expect(page.getByRole('button',{name:'设备控件',exact:true})).toBeVisible()
    await page.locator('.control-library').getByRole('button',{name:'日历',exact:true}).click()
  } else {
    await page.getByRole('button',{name:'天气控件',exact:true}).click()
    await page.getByRole('button',{name:'天气组合',exact:true}).click()
  }
  await expect(page.getByRole('button',{name:'选择',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.getByLabel('自由画笔画布')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'蓝牙发送',exact:true})).toBeDisabled()
})

for(const kind of ['calendar','clock']) test(`${kind} cannot send or store a custom dynamic page, even with a connected device`,async({page})=>{
  await page.addInitScript({path:fileURLToPath(new URL('./virtual-bluetooth.js',import.meta.url))})
  // A misleading static query never changes a native dynamic template's type.
  await page.goto(`/?image-fixture=empty#/create/canvas/${kind}-native?width=400&height=300&pageMode=static`)
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  await page.getByRole('button',{name:/^(打开浏览器记住的设备|连接其他设备)$/}).click()
  await page.getByRole('button',{name:/选择附近设备/}).click()
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  await expect(page.locator('.native-template-title span')).toContainText('设备动态页面')
  await expect(page.getByRole('note')).toContainText('定制动态页面暂不支持保存到设备')
  await expect(page.getByRole('button',{name:'蓝牙发送',exact:true})).toBeDisabled()
  await expect(page.getByLabel('保存到槽位',{exact:true})).toHaveCount(0)
  await expect(page.getByLabel('发送时保存到设备槽',{exact:true})).toHaveCount(0)
  const before=await page.evaluate(()=>(window as any).__inktagImageCommands.slice())
  await savePage(page)
  const [record]=await libraryRecords(page,'pages')
  expect(JSON.parse(record.document).pageMode).toBe('dynamic')
  expect(await page.evaluate(()=>(window as any).__inktagImageCommands)).toEqual(before)
  await page.goto('/?image-fixture=empty#/library?tab=pages')
  // The existing browser grant reconnects the same virtual device on navigation.
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  const card=page.locator('.page-resource')
  await expect(card).toContainText('定制动态页面暂不能保存到设备')
  await expect(card.getByRole('button',{name:'发送到屏幕',exact:true})).toBeDisabled()
  await expect(card.getByRole('button',{name:'发送并保存到设备槽',exact:true})).toBeDisabled()
})

for(const [mode,width] of [['dynamic',1280],['dynamic',320]] as const) test(`slot carousel in ${mode} edits ordered references, undoes and persists at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:740})
  await page.goto(`/#/create/canvas/blank?width=400&height=300&pageMode=${mode}`)
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  if(width===320)await page.getByRole('button',{name:'打开编辑面板',exact:true}).click()
  await page.locator('.control-library').getByRole('button',{name:'图槽轮播',exact:true}).click()
  if(width===320){
    await page.getByRole('button',{name:'打开编辑面板',exact:true}).click()
    await page.getByRole('navigation',{name:'编辑面板',exact:true}).getByRole('tab',{name:'属性',exact:true}).click()
  }
  const numbers=page.getByLabel('轮播图槽编号',{exact:true})
  await numbers.fill('0')
  await expect(numbers).toHaveAttribute('aria-invalid','true')
  await numbers.fill('1, 3, 2')
  await expect(numbers).toHaveAttribute('aria-invalid','false')
  await page.getByLabel('轮播间隔（秒）',{exact:true}).fill('120')
  await numbers.press('Tab')
  await page.getByRole('button',{name:'撤销',exact:true}).click()
  await expect(page.getByLabel('轮播间隔（秒）',{exact:true})).toHaveValue('300')
  await page.getByRole('button',{name:'重做',exact:true}).click()
  await expect(page.getByLabel('轮播间隔（秒）',{exact:true})).toHaveValue('120')
  await expect(page.getByRole('button',{name:'添加本地图片',exact:true})).toHaveCount(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await savePage(page)
  const [record]=await libraryRecords(page,'pages'),doc=parseDocument(record.document)
  expect(doc.pageMode).toBe(mode)
  expect(doc.widgets[0].imageSlots).toEqual({slotIds:[0,2,1],intervalSeconds:120})
  expect(doc.widgets[0].image).toBeUndefined()
  await page.goto('/#/library?tab=pages')
  const card=page.locator('.page-resource')
  await expect(card).toContainText(mode==='dynamic'?'定制动态页面暂不能保存到设备':'主机动态页面暂不支持自动推送')
  await expect(card.getByRole('button',{name:'发送到屏幕',exact:true})).toBeDisabled()
  await card.getByRole('link',{name:'继续编辑',exact:true}).click()
  await expect(page.getByRole('status').filter({hasText:'已打开本地页面'})).toBeVisible()
})

for(const source of ['page','template'] as const) test(`removed device-info starter does not lose a saved ${source}`,async({page})=>{
  await page.goto('/#/create/canvas/blank?width=400&height=300')
  await expect(page.getByLabel('创作画板')).toBeVisible({timeout:15000})
  const table=source==='page'?'pages':'templates'
  const document=JSON.stringify({version:1,width:400,height:300,widgets:[{id:'saved-label',name:'保留的标签',kind:'text',x:10,y:20,width:180,height:30,
    cells:[[{text:'Saved device label'}]],style:{fontSize:12,color:'#000000',bold:false}}]})
  const record={id:`saved-device-${source}`,templateId:'device-info-native',name:'我的设备页面',kind:'device-info',width:400,height:300,document,updatedAt:123}
  await page.evaluate(async({table,record})=>{
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('inktag-webui');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})
    try {await new Promise<void>((resolve,reject)=>{const transaction=database.transaction(table,'readwrite');transaction.objectStore(table).put(record);transaction.oncomplete=()=>resolve();transaction.onabort=()=>reject(transaction.error)})}finally{database.close()}
  },{table,record})
  await page.goto(`/#/create/canvas/device-info-native?width=400&height=300&${source}=${record.id}`)
  await expect(page.locator('footer [role=status]')).toContainText(source==='page'?'已打开本地页面':'已从模板创建独立页面')
  await expect(page.locator('.layer-list button')).toHaveText('保留的标签')
  expect(await libraryRecords(page,table)).toEqual([record])
  await savePage(page)
  const [saved]=await libraryRecords(page,'pages')
  expect(saved.document).toBe(document)
  if(source==='template') expect(await libraryRecords(page,'templates')).toEqual([record])
  await page.goto('/#/create/canvas/device-info-native?width=400&height=300')
  await expect(page.getByRole('heading',{name:'模板与分辨率不匹配'})).toBeVisible()
})

test('saving as a template creates reusable fixed-size copies and never changes the source', async ({ page }) => {
  await page.goto('/#/create/canvas/blank?width=212&height=104&color=10')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await page.locator('.control-library').getByRole('button', { name: '文字', exact: true }).click()
  await page.getByRole('button', { name: '保存作品' }).click()
  let dialog = page.getByRole('dialog', { name: '保存作品' })
  await dialog.getByRole('radio', { name: '模板', exact: true }).check()
  await dialog.getByLabel('作品名称').fill('我的任务模板')
  await dialog.getByLabel('作品类型').selectOption('todo')
  await dialog.getByRole('button', { name: '保存模板', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('footer [role="status"]')).toContainText('模板已保存')
  const [source] = await libraryRecords(page, 'templates')
  expect(()=>parseDocument(source.document),source.document).not.toThrow()
  expect(source.kind).toBe('todo')
  expect(await libraryRecords(page, 'pages')).toHaveLength(0)

  await page.goto('/#/create')
  await page.getByLabel('模板来源').selectOption('mine')
  await expect(page.locator('.template-card')).toHaveCount(1)
  await expect(page.locator('.template-card img')).toBeVisible()
  await page.locator('.template-card').click()
  await expect(page.locator('footer [role="status"]')).toContainText('已从模板创建独立页面')
  await expect(page.locator('.native-template-title span')).toContainText('212 × 104 · 六色')
  await expect(page.locator('.layer-list button')).toHaveCount(1)
  await page.locator('.control-library').getByRole('button', { name: '分割线', exact: true }).click()
  await page.getByRole('button', { name: '保存作品' }).click()
  dialog = page.getByRole('dialog', { name: '保存作品' })
  await expect(dialog.getByLabel('作品类型')).toHaveValue('todo')
  await dialog.getByLabel('作品名称').fill('今天的任务')
  await dialog.getByRole('button', { name: '保存页面', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(await libraryRecords(page, 'templates')).toEqual([source])
  expect(await libraryRecords(page, 'pages')).toHaveLength(1)

  // Saving a derived template also creates a new record, not a write to the source.
  await page.getByRole('button', { name: '保存作品' }).click()
  await dialog.getByRole('radio', { name: '模板', exact: true }).check()
  await dialog.getByLabel('作品名称').fill('第二个模板')
  await dialog.getByRole('button', { name: '保存模板', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const templates = await libraryRecords(page, 'templates')
  expect(templates).toHaveLength(2)
  expect(templates.find(template => template.id === source.id)).toEqual(source)
  await page.goto('/#/create')
  await page.getByLabel('模板来源').selectOption('mine')
  await page.getByRole('button', { name: '删除模板 我的任务模板', exact: true }).click()
  await page.getByRole('dialog', { name: '删除自建模板' }).getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.locator('.template-card')).toHaveCount(1)
  await page.getByRole('link', { name: '我的页面', exact: true }).click()
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await page.getByRole('link', { name: '继续编辑' }).click()
  await expect(page.locator('footer [role="status"]')).toContainText('已打开本地页面')
  await expect(page.locator('.layer-list button')).toHaveCount(2)
})

test('My pages filters by type, fixed resolution, orientation and name and can clear filters', async ({ page }) => {
  await page.goto('/#/library')
  await expect(page.getByRole('region', { name: '页面筛选' })).toBeVisible()
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('inktag-webui'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
    })
    const records = [
      { id: 'tasks-wide', name: '今日待办', kind: 'todo', width: 400, height: 300, updatedAt: 3 },
      { id: 'tasks-tall', name: '明日待办', kind: 'todo', width: 300, height: 400, updatedAt: 2 },
      { id: 'calendar-square', name: '桌面日历', kind: 'calendar', width: 152, height: 152, updatedAt: 1 },
    ]
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('pages', 'readwrite')
      for (const record of records) tx.objectStore('pages').put({ ...record, templateId: 'blank', document: JSON.stringify({ version: 1, width: record.width, height: record.height, widgets: [], colorMode: 2 }) })
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
    })
    database.close()
  })
  await page.reload()
  await expect(page.locator('.page-resource')).toHaveCount(3)
  await page.getByRole('button', { name: '待办', exact: true }).click()
  await page.getByLabel('页面分辨率').selectOption('400x300')
  await expect(page.locator('.page-resource')).toHaveCount(2)
  await page.getByRole('button', { name: '竖屏页面', exact: true }).click()
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await expect(page.locator('.page-resource')).toContainText('明日待办')
  await page.getByLabel('搜索页面').fill('今日')
  await expect(page.getByText('没有匹配的页面')).toBeVisible()
  await page.getByRole('button', { name: '清除筛选', exact: true }).first().click()
  await expect(page.locator('.page-resource')).toHaveCount(3)
  await page.getByRole('button', { name: '方屏页面', exact: true }).click()
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await expect(page.locator('.page-resource')).toContainText('桌面日历')
})

for(const width of [320,1280]) test(`templates and saved pages filter all three rendering types at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:740})
  await page.goto('/#/create')
  await expect(page.getByLabel('模板页面类型')).toBeVisible()
  const assertSizeFiltersShareRow=async(root:string)=>{
    const resolution=await page.locator(`${root} .template-resolution-filter`).boundingBox()
    const orientation=await page.locator(`${root} .orientation-filter`).boundingBox()
    expect(Math.abs(resolution!.y-orientation!.y)).toBeLessThan(1)
    expect(resolution!.x+resolution!.width).toBeLessThanOrEqual(orientation!.x)
    expect(await page.locator(`${root} .orientation-filter`).evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
  }
  await assertSizeFiltersShareRow('.create-page')
  await page.evaluate(async()=>{
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('inktag-webui');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})
    try {
      await new Promise<void>((resolve,reject)=>{
        const tx=database.transaction(['pages','templates'],'readwrite')
        for(const table of ['pages','templates'])for(const [mode,name] of [['static','静态作品'],['dynamic','设备作品'],['host-dynamic','主机作品']]) {
          tx.objectStore(table).put({id:`${table}-${mode}`,name,kind:'custom',templateId:'blank',width:400,height:300,updatedAt:1,
            document:JSON.stringify({version:1,width:400,height:300,widgets:[],pageMode:mode})})
        }
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)
      })
    } finally {database.close()}
  })
  await page.reload()
  await page.getByLabel('模板来源').selectOption('mine')
  await expect(page.locator('.template-card')).toHaveCount(3)
  const templateFilter=page.getByLabel('模板页面类型')
  await expect(templateFilter.locator('option')).toHaveText(['全部页面类型','静态页面','设备动态页面','主机动态页面'])
  for(const [mode,name] of [['static','静态作品'],['dynamic','设备作品'],['host-dynamic','主机作品']]) {
    await templateFilter.selectOption(mode)
    await expect(page.locator('.template-card')).toHaveCount(1)
    await expect(page.locator('.template-card')).toContainText(name)
  }
  await page.getByLabel('模板分辨率').selectOption('400x300')
  await page.getByPlaceholder('搜索模板').fill('主机')
  await expect(page.locator('.template-card')).toHaveCount(1)
  await templateFilter.selectOption('static')
  await expect(page.getByText('没有匹配的模板',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.getByRole('link',{name:'我的页面',exact:true}).click()
  await expect(page.locator('.page-resource')).toHaveCount(3)
  const pageFilter=page.getByLabel('页面类型筛选')
  await assertSizeFiltersShareRow('.library-page')
  for(const [mode,name] of [['static','静态作品'],['dynamic','设备作品'],['host-dynamic','主机作品']]) {
    await pageFilter.selectOption(mode)
    await expect(page.locator('.page-resource')).toHaveCount(1)
    await expect(page.locator('.page-resource')).toContainText(name)
  }
  await page.getByLabel('搜索页面').fill('主机')
  await pageFilter.selectOption('static')
  await expect(page.getByText('没有匹配的页面',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'清除筛选',exact:true}).first().click()
  await expect(pageFilter).toHaveValue('all')
  await expect(page.locator('.page-resource')).toHaveCount(3)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})

for (const width of [320, 390]) {
  test(`save choice dialog fits ${width}px phone and supports keyboard cancellation`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/#/create/canvas/blank?width=400&height=300')
    await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
    await page.keyboard.press('ControlOrMeta+s')
    const dialog = page.getByRole('dialog', { name: '保存作品' })
    await expect(dialog.getByRole('radio', { name: '页面', exact: true })).toBeChecked()
    expect(await dialog.evaluate(element => { const bounds = element.getBoundingClientRect(); return element.scrollWidth <= element.clientWidth && bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight })).toBe(true)
    await dialog.getByRole('radio', { name: '模板', exact: true }).check()
    await dialog.getByLabel('作品名称').fill('手机模板')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: '保存作品', exact: true })).toBeFocused()
    expect(await libraryRecords(page, 'templates')).toHaveLength(0)
  })
}

test('creation opens the canvas by default and saves an editable page with a preview', async ({ page }) => {
  await page.goto('/#/create')
  await page.getByRole('button', { name: '课表', exact: true }).click()
  await page.locator('.template-card').first().click()
  await expect(page).toHaveURL(/#\/create\/canvas\//)
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.leafer-lab .native-template-title strong')).toHaveText('一周课表')
  await expect(page.locator('.lab-mode-tools').getByRole('button', { name: '画笔' }).locator('span')).toBeVisible()
  await savePage(page)
  await expect(page.locator('.leafer-lab footer [role="status"]')).toContainText('页面已保存到本机资源库')

  await page.goto('/#/library')
  await expect(page.getByRole('button', { name: /我的页面/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /布局草稿/ })).toHaveCount(0)
  await expect(page.getByText('一周课表')).toBeVisible()
  await expect(page.locator('.resource-preview img')).toBeVisible()
  await expect(page.getByRole('link', { name: '继续编辑' })).toBeVisible()
  await page.getByRole('link', { name: '继续编辑' }).click()
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.leafer-lab .native-template-title strong')).toHaveText('一周课表')
})

for (const failure of ['invalid-json', 'invalid-document', 'geometry-mismatch', 'read-failure', 'missing', 'invalid-template'] as const) {
  test(`failed restore protects the source and disables output: ${failure}`, async ({ page }) => {
    const table = failure === 'invalid-template' ? 'templates' : 'pages'
    const id = `protected-${failure}`
    if (failure === 'read-failure') await page.addInitScript(() => {
      const original = IDBObjectStore.prototype.get
      IDBObjectStore.prototype.get = function (query) {
        if (this.name === 'pages' && query === 'protected-read-failure' && sessionStorage.getItem('restore-recovered') !== '1') {
          throw new DOMException('Isolated read failure fixture', 'UnknownError')
        }
        return original.call(this, query)
      }
    })
    await page.goto('/#/create/canvas/blank?width=400&height=300')
    await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
    const document = failure === 'invalid-json' || failure === 'invalid-template' ? '{invalid'
      : JSON.stringify(failure === 'invalid-document' ? { version: 999 } : {
        version: 1, width: failure === 'geometry-mismatch' ? 200 : 400, height: 300, colorMode: 2, widgets: [],
      })
    const record = { id, name: '需要保护的原稿', templateId: 'blank', kind: 'custom', width: 400, height: 300, document, updatedAt: 123 }
    if (failure !== 'missing') await page.evaluate(async ({ table, record }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('inktag-webui'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
      })
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = database.transaction(table, 'readwrite')
          transaction.objectStore(table).put(record)
          transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error)
        })
      } finally { database.close() }
    }, { table, record })
    await page.goto(`/#/create/canvas/blank?width=400&height=300&${table === 'pages' ? 'page' : 'template'}=${id}`)
    await expect(page.locator('footer [role="status"]')).toContainText('原稿不会被覆盖')
    await expect(page.getByRole('button', { name: '保存作品', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '下载 PNG', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '蓝牙发送', exact: true })).toBeDisabled()
    await page.keyboard.press('ControlOrMeta+s')
    await expect(page.getByRole('dialog', { name: '保存作品' })).toHaveCount(0)
    expect(await libraryRecords(page, table)).toEqual(failure === 'missing' ? [] : [record])
    expect(await libraryRecords(page, table === 'pages' ? 'templates' : 'pages')).toEqual([])
    if (failure === 'read-failure') {
      await page.evaluate(() => sessionStorage.setItem('restore-recovered', '1'))
      await page.reload()
      await expect(page.locator('footer [role="status"]')).toContainText('已打开本地页面')
      await expect(page.getByRole('button', { name: '保存作品', exact: true })).toBeEnabled()
      expect(await libraryRecords(page, 'pages')).toEqual([record])
    }
  })
}

test('new blank canvas uses selected size, orientation and color on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/#/create')
  const actions = page.locator('.create-page .page-actions')
  expect(await actions.evaluate(element => {
    const boxes = [...element.querySelectorAll('a,button')].map(item => item.getBoundingClientRect())
    return element.scrollWidth <= element.clientWidth && boxes.every(box => box.left >= 0 && box.right <= window.innerWidth)
  })).toBe(true)
  await page.getByLabel('模板分辨率').selectOption('212x104')
  await page.getByRole('button', { name: '竖屏模板' }).click()
  await page.getByRole('button', { name: '新建页面', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建页面' })
  await expect(dialog.getByLabel('页面类型')).toHaveValue('static')
  await expect(dialog.getByLabel('画板宽度')).toHaveValue('104')
  await expect(dialog.getByLabel('画板高度')).toHaveValue('212')
  await dialog.getByLabel('画板色彩').selectOption('3')
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: '创建页面' }).click()
  await expect(page).toHaveURL(/create\/canvas\/blank\?width=104&height=212&color=3/)
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.native-template-title strong')).toHaveText('空白页面')
  await expect(page.locator('.native-template-title span')).toContainText('104 × 212 · 四色')
  await expect(page.locator('.layer-list button')).toHaveCount(0)
})

test('connected device asks only for page type and uses its screen, ignoring template filters', async ({ page }) => {
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/#/create')
  await page.getByRole('button', { name: /^(打开浏览器记住的设备|连接其他设备)$/ }).click()
  await page.getByRole('button', { name: /选择附近设备/ }).click()
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  await page.getByLabel('模板分辨率').selectOption('212x104')
  await page.getByRole('button', { name: '竖屏模板' }).click()
  await page.getByRole('button', { name: '新建页面', exact: true }).click()
  const dialog=page.getByRole('dialog',{name:'新建页面'})
  await expect(dialog.getByLabel('页面类型')).toHaveValue('static')
  await expect(dialog.getByLabel('画板宽度')).toHaveCount(0)
  await dialog.getByRole('button',{name:'创建页面',exact:true}).click()
  await expect(page).toHaveURL(/create\/canvas\/blank\?width=400&height=300&color=2/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.native-template-title span')).toContainText('400 × 300 · 三色')
  await expect(page.locator('.native-template-title span')).toContainText('静态页面')
  await expect(page.getByRole('button',{name:'蓝牙发送',exact:true})).toBeEnabled()
})

test('storage upgrade retires old editor documents but preserves current pages, assets and device records', async ({ page }) => {
  await page.route('**/__storage_fixture', route => route.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }))
  await page.goto('/__storage_fixture')
  await page.evaluate(async () => {
    const connection = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('inktag-webui', 70)
      request.onupgradeneeded = () => {
        const schema: Record<string, string[]> = { pages: ['name', 'templateId', 'updatedAt'], assets: ['name', 'type', 'createdAt'],
          screenProfiles: ['name', 'updatedAt'], devicePreferences: ['updatedAt'], nativeTemplateDrafts: ['updatedAt'],
          leaferDrafts: ['templateId', 'updatedAt'], deviceSlotPreviews: ['deviceId', 'updatedAt'], deviceGuiAssetPackages: ['deviceId', 'updatedAt'] }
        for (const [name, indexes] of Object.entries(schema)) {
          const table = request.result.createObjectStore(name, { keyPath: 'id' })
          for (const index of indexes) table.createIndex(index, index)
          if (name === 'deviceSlotPreviews') table.createIndex('[deviceId+slotId]', ['deviceId', 'slotId'])
        }
      }
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = connection.transaction([...connection.objectStoreNames], 'readwrite')
      tx.objectStore('pages').put({ id: 'historical-page', name: '历史图片页面', templateId: 'schedule-week', width: 400, height: 300, document: '{}', createdAt: 1, updatedAt: 1 })
      tx.objectStore('nativeTemplateDrafts').put({ id: 'device-gui:calendar:400x300:2:default', settings: JSON.stringify({ schemaVersion: 1, name: '历史原生页面', kind: 'calendar', width: 400, height: 300, widgets: [] }), updatedAt: 2 })
      tx.objectStore('leaferDrafts').put({ id: 'current-page', name: '新画板页面', templateId: 'blank', width: 400, height: 300,
        document: JSON.stringify({ version: 1, width: 400, height: 300, colorMode: 2, widgets: [] }), updatedAt: 3 })
      tx.objectStore('assets').put({ id: 'source-image', name: '原图', type: 'image/png', blob: new Blob(), createdAt: 1 })
      tx.objectStore('devicePreferences').put({ id: 'remembered-device', localAlias: '书桌设备', updatedAt: 1 })
      tx.objectStore('screenProfiles').put({ id: 'screen', name: '自建屏幕', updatedAt: 1 })
      tx.objectStore('deviceSlotPreviews').put({ id: 'slot', deviceId: 'remembered-device', slotId: 7, updatedAt: 1 })
      tx.objectStore('deviceGuiAssetPackages').put({ id: 'gui-assets', deviceId: 'remembered-device', updatedAt: 1 })
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error)
    })
    connection.close()
  })
  await page.goto('/#/library')
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await expect(page.getByText('新画板页面', { exact: true })).toBeVisible()
  await expect(page.getByText(/历史图片页面|历史原生页面/)).toHaveCount(0)
  await expect(page.getByRole('link', { name: '继续编辑' })).toHaveAttribute('href', /create\/canvas\/blank.*page=current-page/)
  await expect(page.getByRole('button', { name: /布局草稿/ })).toHaveCount(0)
  const counts = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('inktag-webui'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
    })
    const names = ['assets', 'devicePreferences', 'screenProfiles', 'deviceSlotPreviews', 'deviceGuiAssetPackages']
    const counts = await Promise.all(names.map(name => new Promise<number>((resolve, reject) => {
      const request = database.transaction(name).objectStore(name).count(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error)
    })))
    const retired = ['nativeTemplateDrafts', 'leaferDrafts'].some(name => database.objectStoreNames.contains(name))
    database.close(); return { counts, retired }
  })
  expect(counts).toEqual({ counts: [1, 1, 1, 1, 1], retired: false })
  await page.getByRole('link', { name: '继续编辑' }).click()
  await expect(page.locator('footer [role="status"]')).toContainText('已打开本地页面')
})

test('separate pages from one blank size never overwrite each other and editing updates only that page', async ({ page }) => {
  const createAndSave = async () => {
    await page.goto('/#/create/canvas/blank?width=400&height=300')
    await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
    await savePage(page)
    await expect(page.locator('footer [role="status"]')).toContainText('页面已保存')
    await page.goto('/#/library')
  }
  await createAndSave()
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await createAndSave()
  await expect(page.locator('.page-resource')).toHaveCount(2)
  await page.locator('.page-resource').first().getByRole('link', { name: '继续编辑' }).click()
  await expect(page).toHaveURL(/create\/canvas\/blank.*page=canvas-/)
  await expect(page.locator('footer [role="status"]')).toContainText('已打开本地页面')
  await page.locator('.control-library').getByRole('button', { name: '文字', exact: true }).click()
  await savePage(page)
  await expect(page.locator('footer [role="status"]')).toContainText('页面已保存')
  await page.goto('/#/library')
  await expect(page.locator('.page-resource')).toHaveCount(2)
  await page.locator('.page-resource').first().getByRole('button', { name: '复制', exact: true }).click()
  await expect(page.locator('.page-resource')).toHaveCount(3)
  const copy = page.locator('.page-resource').filter({ hasText: '空白页面 副本' })
  await copy.getByRole('link', { name: '继续编辑' }).click()
  await expect(page.locator('.native-template-title strong')).toHaveText('空白页面 副本')
  await expect(page.locator('.layer-list button')).toHaveCount(1)
  await page.goto('/#/library')
  await page.locator('.page-resource').filter({ hasText: '空白页面 副本' }).getByRole('button', { name: '删除', exact: true }).click()
  await page.getByRole('dialog', { name: '删除本地页面' }).getByRole('button', { name: '删除', exact: true }).click()
  await expect(page.locator('.page-resource')).toHaveCount(2)
})

test('resource images insert into the new canvas without modifying the original asset', async ({ page }) => {
  await page.goto('/#/library?tab=assets')
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 2
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#dc3026'; ctx.fillRect(0, 0, 2, 2)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.locator('input[type="file"]').setInputFiles({ name: '红色素材.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await page.goto('/#/create/canvas/blank?width=400&height=300')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await page.locator('.control-library').getByRole('button', { name: '图片框', exact: true }).click()
  await page.getByRole('button', { name: '从素材库选择' }).click()
  const picker = page.getByRole('dialog', { name: '插入图片素材' })
  await picker.getByRole('button', { name: '红色素材.png' }).click()
  await expect(picker).toHaveCount(0)
  await expect(page.getByRole('button', { name: '替换本地图片' })).toBeVisible()
  await savePage(page)
  await expect(page.getByRole('status').filter({ hasText: '页面已保存' })).toBeVisible()
  await page.goto('/#/library')
  await expect(page.locator('.resource-preview img')).toBeVisible()
  await page.getByRole('button', { name: /图片素材/ }).click()
  await expect(page.locator('.page-resource')).toHaveCount(1)
  await expect(page.getByText('红色素材.png')).toBeVisible()
})

test('template preview uses the same scene pixels as the opened canvas', async ({ page }) => {
  await page.goto('/#/create')
  await page.getByRole('button', { name: '课表', exact: true }).click()
  await page.getByLabel('模板分辨率').selectOption('400x300')
  const card = page.locator('.template-card').first()
  const thumbnail = card.locator('canvas')
  await expect.poll(() => thumbnail.evaluate(canvas => canvas.width)).toBe(400)
  const preview = await thumbnail.evaluate(canvas => canvas.toDataURL('image/png'))
  await card.click()
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 PNG' }).click()
  const encoded = (await readFile(await (await download).path())).toString('base64')
  const identical = await page.evaluate(async ({ preview, encoded }) => {
    const images = await Promise.all([preview, `data:image/png;base64,${encoded}`].map(async url => createImageBitmap(await (await fetch(url)).blob())))
    const pixels = images.map(image => {
      const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 300
      const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0); image.close()
      return ctx.getImageData(0, 0, 400, 282).data // Device-owned mark is omitted from the send/export image.
    })
    return pixels[0].every((value, i) => value === pixels[1][i])
  }, { preview, encoded })
  expect(identical).toBe(true)
})

test('brush stroke is an undoable editable layer', async ({ page }) => {
  await page.goto('/#/create/canvas/schedule-week-212x104?width=212&height=104')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: '画笔', exact: true }).click()
  const canvas = page.getByLabel('自由画笔画布')
  await expect(canvas).toBeVisible()
  const bounds = await canvas.boundingBox()
  expect(bounds).not.toBeNull()
  await page.mouse.move(bounds!.x + 20, bounds!.y + 45)
  await page.mouse.down()
  await page.mouse.move(bounds!.x + 48, bounds!.y + 55, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator('.layer-list button').first()).toContainText('自由画笔')
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.locator('.layer-list button').filter({ hasText: '自由画笔' })).toHaveCount(0)
  await page.getByRole('button', { name: '重做', exact: true }).click()
  await expect(page.locator('.layer-list button').first()).toContainText('自由画笔')
})

test('compact timetable exposes in-canvas row and column editing without wrapping', async ({ page }) => {
  await page.goto('/#/create/canvas/schedule-week-212x104?width=212&height=104')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await page.locator('.layer-list button').first().click()
  const actions = page.getByRole('toolbar', { name: '课表快捷操作' })
  await expect(actions).toBeVisible()
  for (const name of ['编辑格子', '＋行', '−行', '＋列', '−列']) {
    await expect(actions.getByRole('button', { name, exact: true })).toBeVisible()
  }
  expect(await actions.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await actions.getByRole('button', { name: '＋行' }).click()
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeEnabled()
  await actions.getByRole('button', { name: '−行' }).click()
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled()
})

test('mobile editor keeps the canvas foremost and opens controls or properties on demand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgentData', { value: { mobile: true } }))
  await page.goto('/#/create/canvas/schedule-week?width=400&height=300')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  const header = page.locator('.leafer-lab > .native-template-header')
  await expect(header.getByRole('link', { name: '返回模板' })).toBeVisible()
  await expect(header.getByRole('button', { name: '模板库' })).toHaveCount(0)
  await expect(header.getByRole('textbox', { name: '页面名称' })).toHaveCount(0)
  await expect(header.locator('.native-template-title strong')).toHaveText('一周课表')
  await expect(header.locator('.native-template-title span')).toContainText('400 × 300')
  await expect(header.getByRole('button', { name: '蓝牙发送' })).toBeVisible()
  await expect(header.getByRole('button', { name: '蓝牙发送' })).toBeEnabled()
  await expect(header.getByRole('button', { name: 'NFC 发送', exact: true })).toHaveCount(0)
  await expect(header.getByRole('button', { name: '连接设备', exact: true })).toHaveCount(0)
  await expect(header.getByRole('button', { name: '载入草稿' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '载入草稿' })).toHaveCount(0)
  const headerGeometry = await header.evaluate(element => {
    const back = element.querySelector('a.icon-button')!.getBoundingClientRect()
    const title = element.querySelector('.native-template-title')!.getBoundingClientRect()
    const titleSize = Number.parseFloat(getComputedStyle(element.querySelector('.native-template-title strong')!).fontSize)
    const send = element.querySelector('button[aria-label="蓝牙发送"]')!.getBoundingClientRect()
    return { oneRow: [title, send].every(box => Math.abs(box.top + box.height / 2 - back.top - back.height / 2) <= 2), order: back.right <= title.left && title.right <= send.left, fits: element.scrollWidth <= window.innerWidth, backSize: back.width, titleSize, backTitleGap: Math.round(title.left - back.right) }
  })
  expect(headerGeometry).toEqual({ oneRow: true, order: true, fits: true, backSize: 44, titleSize: 16, backTitleGap: 10 })
  await expect(header).not.toContainText('InkTag')
  await expect(page.locator('.lab-toolbar-options')).toHaveCount(0)
  await expect(page.locator('.lab-mode-tools').getByRole('button')).toHaveCount(4)
  await expect(page.locator('.lab-mode-tools').getByRole('button', { name: '画笔' }).locator('span')).toBeHidden()
  expect(await page.locator('.lab-toolbar').evaluate(element => element.scrollWidth <= window.innerWidth)).toBe(true)
  const controls = page.locator('.leafer-lab .lab-tools')
  const properties = page.locator('.leafer-lab .properties')
  const dock = page.getByRole('navigation', { name: '编辑面板', exact: true })
  await expect(page.locator('.mobile-editor-tabs')).toHaveCount(0)
  await expect(controls).toBeHidden()
  await expect(properties).toBeHidden()
  await dock.getByRole('button', { name: '打开编辑面板' }).click()
  await expect(controls).toBeVisible()
  await expect(properties).toBeHidden()
  const controlsTab = dock.getByRole('tab', { name: '控件与图层' })
  const propertiesTab = dock.getByRole('tab', { name: '属性', exact: true })
  await expect(controlsTab).toHaveAttribute('aria-selected', 'true')
  expect((await dock.boundingBox())!.height).toBeLessThanOrEqual(40)
  await controlsTab.press('ArrowRight')
  await expect(propertiesTab).toBeFocused()
  await expect(propertiesTab).toHaveAttribute('aria-selected', 'true')
  await expect(properties).toBeVisible()
  await expect(controls).toBeHidden()
  const storeToggle = properties.getByRole('checkbox', { name: '发送时保存到设备槽' })
  await expect(storeToggle).toHaveCount(0)
  await dock.getByRole('button', { name: '关闭编辑面板' }).click()
  await expect(properties).toBeHidden()
  await dock.getByRole('button', { name: '打开编辑面板' }).click()
  await expect(properties).toBeVisible()
  await dock.getByRole('tab', { name: '控件与图层' }).click()
  await controls.getByRole('button', { name: '文本框', exact: true }).click()
  await expect(controls).toBeHidden()
  await expect(dock.getByRole('button', { name: '打开编辑面板' })).toBeVisible()
  await dock.getByRole('button', { name: '打开编辑面板' }).click()
  await expect(propertiesTab).toHaveAttribute('aria-selected', 'true')
  await expect(properties).toBeVisible()
  await controlsTab.click()
  await expect(controls).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

for (const width of [320, 390]) {
  test(`mobile bottom sheet refits and centers the whole canvas at ${width}px without changing pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 700 : 844 })
    await page.goto('/#/create/canvas/blank?width=400&height=300')
    await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: '画笔', exact: true }).click()
    const stage = page.locator('.leafer-lab .stage')
    const dock = page.getByRole('navigation', { name: '编辑面板', exact: true })
    const canvas = page.getByLabel('自由画笔画布')
    const geometry = () => canvas.evaluate(element => {
      const board = element.getBoundingClientRect()
      const stage = element.closest('.stage')!.getBoundingClientRect()
      const fullHeight = board.width * 300 / 400 // Drawing excludes only the protected device footer.
      return { scale: board.width / 400, centered: Math.abs(board.left + board.width / 2 - stage.left - stage.width / 2) < 1 && Math.abs(board.top + fullHeight / 2 - stage.top - stage.height / 2) < 1,
        fits: board.left >= stage.left + 9 && board.right <= stage.right - 9 && board.top >= stage.top + 9 && board.top + fullHeight <= stage.bottom - 9 }
    })
    await expect.poll(async () => (await geometry()).centered).toBe(true)
    const fullStage = await stage.boundingBox()
    const fullScale = (await geometry()).scale
    await dock.getByRole('button', { name: '打开编辑面板' }).click()
    await expect(page.locator('.lab-tools')).toBeVisible()
    await expect.poll(async () => (await stage.boundingBox())!.height).toBeLessThan(fullStage!.height - 100)
    await expect.poll(async () => { const view = await geometry(); return view.centered && view.fits && view.scale < fullScale }).toBe(true)
    const openStage = await stage.boundingBox()
    const dockBox = await dock.boundingBox()
    const panelBox = await page.locator('.lab-tools').boundingBox()
    expect(Math.abs(openStage!.y + openStage!.height - dockBox!.y)).toBeLessThan(1)
    expect(Math.abs(dockBox!.y + dockBox!.height - panelBox!.y)).toBeLessThan(1)
    await dock.getByRole('tab', { name: '属性', exact: true }).click()
    await expect(page.locator('.properties')).toBeVisible()
    expect((await stage.boundingBox())!.height).toBe(openStage!.height)
    await expect.poll(async () => (await geometry()).centered).toBe(true)
    await expect(canvas).toHaveAttribute('width', '400')
    await expect(canvas).toHaveAttribute('height', '300')
    await expect(page.locator('.native-template-title span')).toContainText('400 × 300')
    await dock.getByRole('button', { name: '关闭编辑面板' }).click()
    await expect.poll(async () => (await stage.boundingBox())!.height).toBe(fullStage!.height)
    await expect.poll(async () => { const view = await geometry(); return view.centered && view.fits && view.scale === fullScale }).toBe(true)
  })
}

test('erases a wide area while dragging and undoes the entire gesture', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=static')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('画笔').click()
  await button('原始大小').click()
  const brush = page.getByLabel('自由画笔画布')
  const bounds = (await brush.boundingBox())!
  const pointer = (x: number, y: number, steps = 1) => page.mouse.move(bounds.x + x, bounds.y + y, { steps })
  for (const y of [60, 82]) {
    await pointer(30, y)
    await page.mouse.down()
    await pointer(170, y, 8)
    await page.mouse.up()
  }

  const ink = (x: number, y: number) => page.locator('.canvas-host canvas').first().evaluate((element, point) => {
    const canvas = element as HTMLCanvasElement
    const box = canvas.getBoundingClientRect()
    const px = Math.round((point.x - box.left) * canvas.width / box.width)
    const py = Math.round((point.y - box.top) * canvas.height / box.height)
    return canvas.getContext('2d')!.getImageData(px, py, 1, 1).data[0] < 80
  }, { x: bounds.x + x, y: bounds.y + y })
  await expect.poll(() => ink(90, 60)).toBe(true)
  await expect.poll(() => ink(90, 82)).toBe(true)
  await button('橡皮').click()
  await expect(button('橡皮 32 像素')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('橡皮擦画布')).toHaveCSS('cursor', 'none')
  const eraserBounds = (await page.getByLabel('橡皮擦画布').boundingBox())!
  expect(eraserBounds.y).toBeCloseTo(bounds.y)
  await pointer(55, 71)
  await page.mouse.down()
  await pointer(140, 71, 5)
  await expect.poll(() => ink(90, 60)).toBe(false)
  await expect.poll(() => ink(90, 82)).toBe(false)
  await expect.poll(() => ink(168, 82)).toBe(true)
  await page.mouse.up()
  await button('撤销').click()
  await expect.poll(() => ink(90, 60)).toBe(true)
  await expect.poll(() => ink(90, 82)).toBe(true)
})

test('mobile drawing controls wrap, use ink and size icons, and keep separate eraser width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/create/canvas/blank?width=400&height=300')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.native-template-title strong')).toHaveText('空白页面')
  await expect(page.locator('.lab-toolbar-options')).toHaveCount(0)
  const primaryHeight = await page.locator('.lab-toolbar-primary').evaluate(element => element.getBoundingClientRect().height)
  await page.getByRole('button', { name: '画笔', exact: true }).click()
  expect(await page.locator('.lab-toolbar-primary').evaluate(element => element.getBoundingClientRect().height)).toBe(primaryHeight)
  await expect(page.locator('.lab-toolbar-options')).toBeVisible()
  await expect(page.getByRole('group', { name: '画笔颜色' }).getByRole('button')).toHaveCount(3)
  await page.getByRole('button', { name: '画笔 4 像素' }).click()
  await expect(page.getByRole('button', { name: '画笔 4 像素' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '画笔颜色 红' }).click()
  await page.getByRole('button', { name: '橡皮', exact: true }).click()
  await expect(page.getByRole('button', { name: '橡皮 32 像素' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '橡皮 16 像素' }).click()
  await expect(page.getByRole('button', { name: '橡皮 16 像素' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '画笔', exact: true }).click()
  await expect(page.getByRole('button', { name: '画笔 4 像素' })).toHaveAttribute('aria-pressed', 'true')
  const layout = await page.locator('.lab-toolbar').evaluate(element => ({
    fits: element.scrollWidth <= window.innerWidth,
    separated: element.querySelector('.lab-toolbar-options')!.getBoundingClientRect().top >= element.querySelector('.lab-toolbar-primary')!.getBoundingClientRect().bottom,
  }))
  expect(layout.fits).toBe(true)
  expect(layout.separated).toBe(true)
  await expect(page.getByLabel('自由画笔画布')).toBeVisible()
  await page.getByRole('button', { name: '选择', exact: true }).click()
  await expect(page.locator('.lab-toolbar-options')).toHaveCount(0)
  expect(await page.locator('.lab-toolbar-primary').evaluate(element => element.getBoundingClientRect().height)).toBe(primaryHeight)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

for (const width of [320, 360, 390]) test(`a ${width}px phone fits the first toolbar row and aligns zoom to the right`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 })
  await page.goto('/#/create/canvas/blank?width=212&height=104&color=10')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: '画笔', exact: true }).click()
  await expect(page.getByRole('group', { name: '画笔颜色' }).getByRole('button')).toHaveCount(6)
  await expect(page.locator('.lab-mode-tools').getByRole('button', { name: '画笔' }).locator('span')).toBeHidden()
  const row = page.locator('.lab-toolbar-primary')
  await expect(row.getByRole('button')).toHaveCount(11)
  const geometry = await row.evaluate(element => {
    const buttons = [...element.querySelectorAll('button')].map(button => button.getBoundingClientRect())
    return {
      fits: element.scrollWidth <= element.clientWidth && document.documentElement.scrollWidth <= window.innerWidth,
      titleFits: document.querySelector('.native-template-header')!.scrollWidth <= window.innerWidth,
      rowWidth: element.clientWidth,
      endSpace: element.getBoundingClientRect().right - buttons.at(-1)!.right - parseFloat(getComputedStyle(element).paddingRight),
      fitsGroups: buttons[5].right <= buttons[6].left,
      smallestButton: Math.min(...buttons.map(box => box.width)),
    }
  })
  expect(geometry.fits).toBe(true)
  expect(geometry.titleFits).toBe(true)
  expect(Math.abs(geometry.endSpace)).toBeLessThanOrEqual(1)
  expect(geometry.fitsGroups).toBe(true)
  expect(geometry.smallestButton).toBeGreaterThanOrEqual((geometry.rowWidth - 36) / 11 - 0.1)
})

test('canvas exports exact pixels and visible table borders without the base placeholder', async ({ page }) => {
  await page.goto('/#/create/canvas/schedule-week?width=400&height=300')
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15_000 })
  await page.locator('.layer-list button').first().click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 PNG' }).click()
  const file = await download
  const encoded = (await readFile(await file.path())).toString('base64')
  const raster = await page.evaluate(async data => {
    const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width; canvas.height = bitmap.height
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0); bitmap.close()
    const pixels = context.getImageData(350, 284, 46, 14).data
    const border = context.getImageData(16, 48, 1, 1).data
    return { size: [canvas.width, canvas.height], white: Array.from(pixels).every((value, index) => index % 4 === 3 || value === 255), border: border[0] < 64 && border[1] < 64 && border[2] < 64 }
  }, encoded)
  expect(raster).toEqual({ size: [400, 300], white: true, border: true })
  await expect(page.locator('.leafer-lab footer [role="status"]')).toContainText('设备标识占位不包含')
})
