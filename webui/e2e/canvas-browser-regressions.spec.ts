import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { cellFrame, EditorCore } from '../../packages/inktag-editor-core/src/index'

test.use({ locale: 'zh-CN' })
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
})
async function open(page: Page, template: string, mode = 'static') {
  await page.goto(`/#/create/canvas/${template}?width=400&height=300&pageMode=${mode}`)
  await expect(page.getByLabel('创作画板')).toBeVisible({ timeout: 15000 })
}
async function editFirstCell(page: Page, width: number, name: string | RegExp) {
  if (width < 768) await page.getByRole('button', { name: '打开编辑面板', exact: true }).click()
  await page.locator('.layer-select').filter({ hasText: name }).first().click()
  if (width < 768) await page.getByRole('button', { name: '关闭编辑面板', exact: true }).click()
  await page.getByRole('button', { name: '编辑格子', exact: true }).click()
  if (width < 768) {
    await page.getByRole('button', { name: '打开编辑面板', exact: true }).click()
    await page.getByRole('navigation', { name: '编辑面板', exact: true }).getByRole('button', { name: '属性', exact: true }).click()
  }
}

for (const width of [1440, 390]) {
  test(`cell formatting survives the inline-input blur at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await open(page, 'schedule-week')
    await editFirstCell(page, width, /^课表$/)
    const inspector = page.locator('.properties')
    await expect(inspector.getByRole('heading', { name: '内容 · 1 行 1 列', exact: true })).toBeVisible()
    const size = inspector.getByLabel('选中文字字号', { exact: true })
    const bitmap = await size.evaluate(element => element.tagName === 'SELECT')
    const selected = bitmap ? (await size.locator('option').first().getAttribute('value'))! : '18'
    if (bitmap) await size.selectOption(selected)
    else await size.fill(selected)
    await inspector.getByRole('button', { name: '文字颜色 · 红', exact: true }).click()
    await expect(size).toHaveValue(selected)
    await expect(inspector.getByRole('button', { name: '文字颜色 · 红', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await inspector.getByRole('button', { name: '选整个控件', exact: true }).click()
    await expect(inspector.getByLabel('字号', { exact: true })).toBeVisible()
  })
  test(`todo completion survives the inline-input blur at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await open(page, 'blank')
    if (width < 768) await page.getByRole('button', { name: '打开编辑面板', exact: true }).click()
    await page.locator('.control-library').getByRole('button', { name: '待办事项', exact: true }).click()
    // A newly added widget is already selected; editing its first cell focuses the inline input.
    await page.getByRole('button', { name: '编辑格子', exact: true }).click()
    if (width < 768) {
      await page.getByRole('button', { name: '打开编辑面板', exact: true }).click()
      await page.getByRole('navigation', { name: '编辑面板', exact: true }).getByRole('button', { name: '属性', exact: true }).click()
    }
    await page.getByRole('button', { name: '标为完成', exact: true }).click()
    await expect(page.getByRole('button', { name: '标为未完成', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await expect(page.getByRole('button', { name: '标为完成', exact: true })).toBeVisible()
  })
}

for (const [width, height, touch] of [[1440, 900, false], [390, 844, true], [320, 640, true]] as const) {
  test.describe(`canvas selection ${width}px`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

    async function canvasPoint(page: Page, x: number, y: number) {
      const box = (await page.locator('.stage').boundingBox())!
      const zoom = Math.min(1, (box.width - 20) / 400, (box.height - 20) / 300)
      return { x: box.x + (box.width - 400 * zoom) / 2 + x * zoom, y: box.y + (box.height - 300 * zoom) / 2 + y * zoom }
    }
    async function tap(page: Page, x: number, y: number, twice = false) {
      const point = await canvasPoint(page, x, y)
      if (touch) {
        await page.touchscreen.tap(point.x, point.y)
        if (twice) await page.touchscreen.tap(point.x, point.y)
      } else if (twice) await page.mouse.dblclick(point.x, point.y)
      else await page.mouse.click(point.x, point.y)
    }
    async function add(page: Page, kind: '表格' | '文字') {
      const name = kind === '文字' ? '文本框' : kind
      if (touch) await page.getByRole('group', { name: '快捷添加控件' }).getByRole('button', { name: '添加' + name, exact: true }).tap()
      else await page.locator('.control-library').getByRole('button', { name, exact: true }).click()
    }
    function layout(kind: 'table' | 'text') {
      const core = new EditorCore({ version: 1, width: 400, height: 300, pageMode: 'static', colorMode: 2, footerInset: 0, widgets: [] })
      core.add(kind, { fontFamily: 'InkTag Pixel Body', fontSize: 12 })
      return core.selected!
    }

    test('one tap selects a cell and two edit at the cell without losing text on blur', async ({ page }) => {
      await open(page, 'blank')
      await add(page, '表格')
      const table = layout('table')
      const center = cellFrame(table, 1, 1), x = center.x + center.width / 2, y = center.y + center.height / 2
      await tap(page, 20, 40)
      await tap(page, x, y)
      const menu = page.getByRole('region', { name: '单元格样式' })
      const bg = menu.getByLabel('背景填充', { exact: true })
      await expect(menu).toBeVisible()
      await expect(page.getByRole('textbox', { name: '单元格内容' })).toHaveCount(0)
      await bg.selectOption({ label: '红' })
      await expect(bg).toHaveValue('#dc3026')
      await tap(page, x, y, true)
      const input = page.getByRole('textbox', { name: '单元格内容' })
      await expect(input).toBeFocused()
      await expect(input).toHaveValue('点击编辑')
      const [bounds, expected] = await Promise.all([input.boundingBox(), canvasPoint(page, center.x, center.y)])
      expect(Math.abs(bounds!.x - expected.x)).toBeLessThan(3)
      expect(Math.abs(bounds!.y - expected.y)).toBeLessThan(3)
      await input.fill('新表格内容')
      const next = cellFrame(table, 1, 2)
      await tap(page, next.x + next.width / 2, y)
      await expect(input).toHaveCount(0)
      await expect(menu).toBeVisible()
      await expect(bg).not.toHaveValue('#dc3026')
      await tap(page, x, y, true)
      await expect(input).toHaveValue('新表格内容')
      await input.press('Escape')
      await menu.getByRole('button', { name: '清空单元格', exact: true }).click()
      await tap(page, x, y, true)
      await expect(input).toHaveValue('')
      await input.press('Escape')
      await expect(page.locator('.layer-row')).toHaveCount(1)
    })

    test('loads calligraphy and resizes a text box live in a compact formatting toolbar', async ({ page }) => {
      await page.goto('/#/create/canvas/blank?width=400&height=300&pageMode=static&color=9')
      await expect(page.getByLabel('创作画板')).toBeVisible()
      await add(page, '文字')
      const widget = layout('text')
      await tap(page, widget.x + widget.width / 2, widget.y + widget.height / 2)
      const menu = page.getByRole('region', { name: '文字样式' })
      await expect(menu).toBeVisible()
      expect(await menu.evaluate(el => el.clientHeight <= 118 && el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
      await expect(menu.getByLabel('背景填充', {exact:true}).locator('option')).toHaveCount(17)
      const family = menu.getByLabel('选中文字字体', { exact: true })
      await family.selectOption('wqy9-lunar')
      await family.selectOption({ label: '马善政书法' })
      await expect(family).toHaveAttribute('aria-busy', 'false')
      await expect(family).toHaveValue('"InkTag Ma Shan Zheng"')
      expect(await page.evaluate(() => [...document.fonts].some(face => face.family === 'InkTag Ma Shan Zheng' && face.status === 'loaded'))).toBe(true)

      const size = menu.getByLabel('选中文字字号', { exact: true })
      await expect(size).toHaveValue('32')
      const inline = page.getByRole('textbox', { name: '画布文字编辑', exact: true })
      async function frame() {
        await menu.getByRole('button', { name: '编辑文字', exact: true }).click()
        await expect(inline).toBeFocused()
        await expect(inline.locator('span').first()).toHaveCSS('font-family', '"InkTag Ma Shan Zheng"')
        const bounds = (await inline.boundingBox())!
        await inline.press('Escape')
        return bounds
      }
      const original = await frame()
      await size.fill('48')
      const large = await frame()
      await size.fill('16')
      const small = await frame()
      expect(large.width).toBeGreaterThan(original.width)
      expect(large.height).toBeGreaterThan(original.height)
      expect(small.width).toBeLessThan(original.width)
      expect(small.height).toBeLessThan(original.height)
      await page.getByRole('button', { name: '撤销', exact: true }).click()
      await expect(size).toHaveValue('48')
    })

    test('using the overlapping style menu breaks a canvas double-tap gesture', async ({ page }) => {
      await open(page, 'blank')
      await add(page, '文字')
      await tap(page, 26, 25)
      const menu = page.getByRole('region', { name: '文字样式' })
      await expect(menu).toBeHidden()
      const hit = await canvasPoint(page, 195, 141)
      const covered = await canvasPoint(page, 195, 169)
      const press = (x: number, y: number) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
      const start = Date.now()
      await press(hit.x, hit.y)
      const bold = menu.getByRole('button', { name: '加粗文字' })
      const box = (await bold.boundingBox())!
      // Reproduce an overlap without depending on the menu's automatic placement.
      await menu.evaluate((element, { x, y }) => { element.style.transform = `translate(${x}px,${y}px)` },
        { x: covered.x - box.x - box.width / 2, y: covered.y - box.y - box.height / 2 })
      await press(covered.x, covered.y)
      await press(hit.x, hit.y)
      expect(Date.now() - start).toBeLessThan(400)
      await expect(page.getByRole('textbox', { name: '画布文字编辑' })).toHaveCount(0)
      await expect(bold).toHaveAttribute('aria-pressed', 'true')
    })

    test('text uses a style menu on one tap and an inline editor on two taps, with undoable deletion', async ({ page }) => {
      await open(page, 'blank')
      await add(page, '文字')
      const widget = layout('text'), x = widget.x + widget.width / 2, y = widget.y + widget.height / 2
      await tap(page, x, y)
      const menu = page.getByRole('region', { name: '文字样式' })
      await expect(menu).toBeVisible()
      await expect(page.getByRole('textbox', { name: '画布文字编辑' })).toHaveCount(0)
      const color = menu.getByLabel('文字颜色', { exact: true })
      const background = menu.getByLabel('背景填充', { exact: true })
      await color.selectOption({ label: '黑' })
      await expect(color).toHaveValue('#000000')
      await background.selectOption({ label: '白' })
      await expect(background).toHaveValue('#ffffff')
      await tap(page, x, y, true)
      const inline = page.getByRole('textbox', { name: '画布文字编辑' })
      await expect(inline).toBeFocused()
      await expect(inline).toHaveText('输入文字')
      await inline.fill('原位编辑')
      await inline.press('Escape')
      await expect(menu).toBeVisible()
      await tap(page, x, y, true)
      await expect(inline).toHaveText('原位编辑')
      await inline.press('Escape')
      await menu.getByRole('button', { name: '删除所选控件', exact: true }).click()
      await expect(page.locator('.layer-row')).toHaveCount(0)
      await page.getByRole('button', { name: '撤销', exact: true }).click()
      await expect(page.locator('.layer-row')).toHaveCount(1)
    })
  })
}

test('a high density 3.98-inch screen starts a new control at 24 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/create/canvas/blank?width=768&height=552&pageMode=static')
  await expect(page.getByLabel('创作画板')).toBeVisible()
  await page.locator('.control-library').getByRole('button', { name: '文字', exact: true }).click()
  await expect(page.locator('.native-template-title span')).toHaveAttribute('title','估算 238 PPI')
  const sidebar=page.locator('.properties')
  await expect(sidebar.getByLabel('选中文字字号', { exact: true })).toHaveValue('24')
  await sidebar.getByText('位置与图层', { exact: true }).click()
  await expect(sidebar.getByLabel('宽度', { exact: true })).toHaveValue('480')
})

for (const mode of ['static', 'dynamic', 'host-dynamic']) test(`320px ${mode} canvas fits the client width with a real scrollbar gutter`, async ({ page }) => {
  // Force a non-overlay scrollbar so comparing against innerWidth cannot hide the 15px regression.
  await page.setViewportSize({ width: 320, height: 812 })
  await open(page, 'blank', mode)
  await page.addStyleTag({ content: 'html { overflow-y: scroll !important } ::-webkit-scrollbar { width: 15px }' })
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  await expect.poll(fits).toBe(true)
  await page.getByRole('button', { name: '打开编辑面板', exact: true }).click()
  await expect.poll(fits).toBe(true)
  await page.getByRole('navigation', { name: '编辑面板', exact: true }).getByRole('button', { name: '属性', exact: true }).click()
  await expect.poll(fits).toBe(true)
})

for (const mode of ['static', 'host-dynamic']) test(`${mode} downloads real original-resolution PNG bytes`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await open(page, 'blank', mode)
  const event = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 PNG', exact: true }).click()
  const file = await event, bytes = await readFile((await file.path())!)
  expect(await file.failure()).toBeNull()
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect(bytes.readUInt32BE(16)).toBe(400); expect(bytes.readUInt32BE(20)).toBe(300)
})

test('mobile disconnect remains accessible when only its icon is visible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 })
  await page.addInitScript({ path: fileURLToPath(new URL('./virtual-bluetooth.js', import.meta.url)) })
  await page.goto('/?image-fixture=1#/create')
  await page.getByRole('button', { name: '选择设备', exact: true }).click()
  await expect(page.locator('.device-summary strong')).toHaveText('E2E Fixture')
  const button = page.getByRole('button', { name: '断开设备', exact: true })
  await expect(button).toBeVisible()
  await expect(button.locator('span')).toBeHidden()
  await button.click()
  await expect(page.locator('.device-summary strong')).toHaveText('未连接')
})
