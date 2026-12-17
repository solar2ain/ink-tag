import { expect, test, type Locator, type Page } from '@playwright/test'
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

for (const width of [1280, 740]) test(`desktop canvas can choose an NFC reader without a BLE connection at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'serial', { value: {
    getPorts: async () => [],
    requestPort: async () => {
      document.documentElement.dataset.nfcChooser = 'opened'
      throw new DOMException('Cancelled', 'NotFoundError')
    },
  } }))
  await open(page, 'blank')
  const header = page.locator('.native-template-header')
  const bluetooth = header.getByRole('button', { name: '蓝牙发送', exact: true })
  const nfc = header.getByRole('button', { name: 'NFC 发送', exact: true })
  await expect(bluetooth.locator('span')).toBeVisible()
  await expect(nfc.locator('span')).toBeVisible()
  const positions = await Promise.all([bluetooth.boundingBox(), nfc.boundingBox()])
  expect(positions[0]!.x + positions[0]!.width).toBeLessThan(positions[1]!.x)
  expect(positions[0]!.y).toBe(positions[1]!.y)
  await expect(header.getByRole('button', { name: '连接设备', exact: true })).toHaveCount(0)
  await nfc.click()
  await expect(page.locator('html')).toHaveAttribute('data-nfc-chooser', 'opened')
  await expect(page.getByRole('dialog', { name: 'NFC 发送' })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: '发送页面' })).toHaveCount(0)
  await expect(nfc).toBeEnabled()
})

test('desktop canvas explains the reader requirement when Web Serial is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'serial', { value: undefined }))
  await open(page, 'blank')
  await page.getByRole('button', { name: 'NFC 发送', exact: true }).click()
  const operation = page.getByRole('dialog', { name: 'NFC 发送' })
  await expect(operation.getByRole('alert')).toContainText('Web Serial')
  await operation.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(operation).toHaveCount(0)
})
async function expectFullWidthActions(actions: Locator) {
  await expect(actions.getByRole('button')).toHaveCount(2)
  const layout = await actions.evaluate(group => {
    const [copy, remove] = [...group.querySelectorAll('button')].map(button => button.getBoundingClientRect())
    const bounds = group.getBoundingClientRect()
    return [copy.left - bounds.left, bounds.right - remove.right, copy.top - remove.top, copy.width - remove.width]
  })
  for (const difference of layout) expect(Math.abs(difference)).toBeLessThanOrEqual(1)
}

test('desktop keeps zoom at the right edge and selected-control actions below Add Controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'blank')
  const row = page.locator('.lab-toolbar-primary')
  const layout = await row.evaluate(element => {
    const zoom = element.querySelector('.zoom-tools')!.getBoundingClientRect()
    const history = element.querySelector('.lab-history-tools')!.getBoundingClientRect()
    return {
      gap: zoom.left - history.right,
      end: element.getBoundingClientRect().right - zoom.right - parseFloat(getComputedStyle(element).paddingRight),
    }
  })
  expect(layout.gap).toBeGreaterThan(8)
  expect(Math.abs(layout.end)).toBeLessThanOrEqual(1)
  await page.locator('.control-library').getByRole('button', { name: '文本框', exact: true }).click()
  const actions = page.locator('.control-library + .control-selection-actions')
  await expectFullWidthActions(actions)
  await expect(actions.getByRole('button', { name: '复制控件', exact: true })).toBeVisible()
  await expect(actions.getByRole('button', { name: '删除控件', exact: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: '锁定图层 文字', exact: true })).toBeVisible()
  const background = page.locator('.properties').getByRole('combobox', { name: '背景填充', exact: true })
  await expect(background.locator('option:checked')).toHaveText('透明')
  const fieldWidth = () => background.evaluate(field => field.getBoundingClientRect().width)
  expect(await fieldWidth()).toBeGreaterThanOrEqual(58)
  const right = page.getByRole('separator', { name: '右侧栏宽度' })
  await right.press('Home')
  await expect(right).toHaveAttribute('aria-valuenow', '216')
  expect(await fieldWidth()).toBeGreaterThanOrEqual(58)
  const left = page.getByRole('separator', { name: '左侧栏宽度' })
  await left.press('Home')
  await expect(left).toHaveAttribute('aria-valuenow', '144')
  await expectFullWidthActions(actions)
  expect(await actions.evaluate(group => group.scrollWidth <= group.clientWidth)).toBe(true)
})

async function canvasPoint(page: Page, x: number, y: number) {
  const box = (await page.locator('.stage').boundingBox())!
  const zoom = Math.min(1, (box.width - 20) / 400, (box.height - 20) / 300)
  return { x: box.x + (box.width - 400 * zoom) / 2 + x * zoom, y: box.y + (box.height - 300 * zoom) / 2 + y * zoom }
}

for (const width of [1440, 390]) {
  test(`cell formatting survives the inline-input blur at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await open(page, 'blank')
    const mobile = width < 768
    if (mobile) await page.getByRole('button', { name: '添加表格', exact: true }).click()
    else await page.locator('.control-library').getByRole('button', { name: '表格', exact: true }).click()
    const core = new EditorCore({ version: 1, width: 400, height: 300, pageMode: 'static', colorMode: 2, footerInset: 0, widgets: [] })
    core.add('table', { fontFamily: 'InkTag Pixel Body', fontSize: 12 })
    const cell = cellFrame(core.selected!, 1, 1)
    const outside = await canvasPoint(page, 20, 40)
    await page.mouse.click(outside.x, outside.y)
    const center = await canvasPoint(page, cell.x + cell.width / 2, cell.y + cell.height / 2)
    await page.mouse.dblclick(center.x, center.y)
    await expect(page.getByRole('textbox', { name: '单元格内容', exact: true })).toBeFocused()
    if (mobile) await page.getByRole('button', { name: '打开编辑面板', exact: true }).click()
    const inspector = page.locator('.properties')
    await expect(inspector.getByRole('heading', { name: '内容 · 2 行 2 列', exact: true })).toBeVisible()
    const size = inspector.getByLabel('选中文字字号', { exact: true })
    const bitmap = await size.evaluate(element => element.tagName === 'SELECT')
    const selected = bitmap ? (await size.locator('option').first().getAttribute('value'))! : '18'
    if (bitmap) await size.selectOption(selected)
    else await size.fill(selected)
    const color = inspector.getByRole('combobox', { name: '文字颜色', exact: true })
    await color.selectOption({ label: '红' })
    await expect(size).toHaveValue(selected)
    await expect(color.locator('option:checked')).toHaveText('红')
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
      await page.getByRole('navigation', { name: '编辑面板', exact: true }).getByRole('tab', { name: '属性', exact: true }).click()
    }
    const properties = page.locator('.control-properties')
    const row = properties.getByRole('group', { name: '条目操作', exact: true })
    const buttonY = await row.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().top))
    expect(buttonY).toHaveLength(3)
    expect(Math.max(...buttonY) - Math.min(...buttonY)).toBeLessThanOrEqual(1)
    expect(await properties.evaluate(panel => {
      const structure = panel.querySelector('.grid-structure')!.getBoundingClientRect()
      const content = panel.querySelector('.rich-editable')!.getBoundingClientRect()
      const geometry = panel.querySelector('.geometry-panel')!.getBoundingClientRect()
      return structure.bottom <= content.top && content.bottom <= geometry.top
    })).toBe(true)
    await row.getByRole('button', { name: '标为完成', exact: true }).click()
    await expect(row.getByRole('button', { name: '标为未完成', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '撤销', exact: true }).click()
    await expect(page.getByRole('button', { name: '标为完成', exact: true })).toBeVisible()
  })
}

for (const [width, height, touch] of [[1440, 900, false], [390, 844, true], [320, 640, true]] as const) {
  test.describe(`canvas selection ${width}px`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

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

    if (touch) test('mobile bottom panel hides canvas quick edit while leaving inline editing available', async ({ page }) => {
      await open(page, 'blank')
      await add(page, '文字')
      const dock = page.getByRole('navigation', { name: '编辑面板', exact: true })
      const openPanel = dock.getByRole('button', { name: '打开编辑面板' })
      const closePanel = dock.getByRole('button', { name: '关闭编辑面板' })
      const styleMenu = page.getByRole('region', { name: '文字样式' })
      await expect(styleMenu).toBeVisible()
      const quickTypography = await styleMenu.getByRole('toolbar', { name: '文字格式' }).evaluate(row =>
        Array.from(row.children, child => ({ height: child.getBoundingClientRect().height, fontSize: getComputedStyle(child).fontSize })))
      await openPanel.click()
      await expect(dock.getByRole('tab', { name: '属性', exact: true })).toHaveAttribute('aria-selected', 'true')
      await expect(styleMenu).toBeHidden()
      const properties = page.getByRole('tabpanel', { name: '属性', exact: true })
      const typography = properties.getByRole('toolbar', { name: '文字格式' })
      expect(await typography.evaluate(row =>
        Array.from(row.children, child => ({ height: child.getBoundingClientRect().height, fontSize: getComputedStyle(child).fontSize })))).toEqual(quickTypography)
      const family = (await typography.getByLabel('选中文字字体', { exact: true }).boundingBox())!
      const size = (await typography.getByLabel('选中文字字号', { exact: true }).boundingBox())!
      const bold = (await typography.getByRole('button', { name: '加粗文字', exact: true }).boundingBox())!
      expect(Math.abs(family.y - size.y)).toBeLessThanOrEqual(2)
      expect(size.x).toBeGreaterThanOrEqual(family.x + family.width)
      expect(bold.x).toBeGreaterThanOrEqual(size.x + size.width)
      expect(await properties.evaluate(panel => panel.scrollWidth <= panel.clientWidth)).toBe(true)
      const typeRow = (await typography.boundingBox())!
      const colors = properties.locator('.canvas-format-colors')
      const colorsBox = (await colors.boundingBox())!
      const colorFields = await colors.getByRole('combobox').evaluateAll(fields =>
        fields.map(field => ({ y: field.getBoundingClientRect().y, height: field.getBoundingClientRect().height })))
      expect(colorFields).toHaveLength(2)
      expect(colorFields[0]).toEqual(colorFields[1])
      expect(colorsBox.y - typeRow.y - typeRow.height).toBeGreaterThanOrEqual(5)
      await expect(properties.getByText('全部文字', { exact: true })).toHaveCount(0)
      const text = properties.getByRole('textbox', { name: '富文本内容' })
      const lines = await text.evaluate(node => {
        const style = getComputedStyle(node)
        return (node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / parseFloat(style.lineHeight)
      })
      expect(lines).toBeCloseTo(3, 1)
      const guide = (await properties.getByRole('group', { name: '段落对齐', exact: true }).boundingBox())!
      expect(Math.abs(guide.y - colorsBox.y)).toBeLessThanOrEqual(2)
      const layoutEdges = await properties.evaluate(panel => {
        const font = panel.querySelector('.rich-format-row')!.getBoundingClientRect()
        const row = panel.querySelector('.rich-style-tools')!.getBoundingClientRect()
        const button = panel.querySelector('.rich-align-row button:last-child')!.getBoundingClientRect()
        const background = panel.querySelector('[aria-label="背景填充"]')!.getBoundingClientRect()
        return [font.right - row.right, button.right - row.right, background.width]
      })
      expect(Math.abs(layoutEdges[0])).toBeLessThanOrEqual(1)
      expect(Math.abs(layoutEdges[1])).toBeLessThanOrEqual(1)
      expect(layoutEdges[2]).toBeGreaterThanOrEqual(58)
      const content = (await text.boundingBox())!
      const frame = (await properties.getByRole('combobox', { name: '文字底框', exact: true }).boundingBox())!
      const rules = (await properties.getByRole('group', { name: '线条样式', exact: true }).boundingBox())!
      expect(content.y).toBeGreaterThanOrEqual(frame.y + frame.height)
      expect(content.y).toBeGreaterThanOrEqual(rules.y + rules.height)
      const disclosure = properties.locator('.control-properties > summary')
      await disclosure.click()
      expect(await disclosure.evaluate(node => ({
        margin: getComputedStyle(node).marginBottom,
        trailing: node.parentElement!.getBoundingClientRect().bottom - node.getBoundingClientRect().bottom,
      }))).toEqual({ margin: '0px', trailing: 0 })
      await disclosure.click()
      await properties.evaluate(panel => { panel.scrollTop = 0 })
      await tap(page, 200, 141, true)
      const editor = page.getByRole('textbox', { name: '画布文字编辑' })
      await expect(editor).toBeFocused()
      await editor.press('Escape')
      await expect(styleMenu).toBeHidden()
      await dock.getByRole('tab', { name: '控件与图层' }).click()
      await expect(styleMenu).toBeHidden()
      await closePanel.click()
      await expect(styleMenu).toBeVisible()

      await add(page, '表格')
      const tableMenu = page.getByRole('toolbar', { name: '整张表格快捷操作' })
      await expect(tableMenu).toBeVisible()
      await openPanel.click()
      await expect(tableMenu).toBeHidden()
      const order = properties.getByRole('group', { name: '图层顺序' })
      const up = order.getByRole('button', { name: '上移一层' })
      const down = order.getByRole('button', { name: '下移一层' })
      await expect(up).toBeDisabled()
      await down.click()
      await expect(up).toBeEnabled()
      await expect(down).toBeDisabled()
      await dock.getByRole('tab', { name: '控件与图层' }).click()
      await expect(page.locator('.layer-list .layer-select')).toHaveText(['文字', '表格'])
      await dock.getByRole('tab', { name: '属性', exact: true }).click()
      await up.click()
      await dock.getByRole('tab', { name: '控件与图层' }).click()
      await expect(page.locator('.layer-list .layer-select')).toHaveText(['表格', '文字'])
      await closePanel.click()
      await expect(tableMenu).toBeVisible()
    })

    if (touch) test('board color and help stay separate from mobile control actions', async ({ page }) => {
      await open(page, 'blank')
      const dock = page.getByRole('navigation', { name: '编辑面板', exact: true })
      const openPanel = dock.getByRole('button', { name: '打开编辑面板', exact: true })
      const propertiesTab = dock.getByRole('tab', { name: '属性', exact: true })
      const controlsTab = dock.getByRole('tab', { name: '控件与图层', exact: true })
      const properties = page.getByRole('tabpanel', { name: '属性', exact: true })
      const palette = properties.locator('details.screen-palette')
      const help = properties.locator(':scope > details:last-child')
      await openPanel.click()
      await propertiesTab.click()
      await expect(palette).toHaveJSProperty('open', false)
      await expect(palette).toHaveClass(/\binspector-section\b/)
      await expect(help.getByText('操作与快捷键', { exact: true })).toBeVisible()
      const guide = properties.locator('.guide-panel')
      await guide.getByText('吸附与参考线', { exact: true }).click()
      const snap = (await guide.getByRole('checkbox', { name: '拖动吸附' }).boundingBox())!
      const show = (await guide.getByRole('checkbox', { name: '显示参考线' }).boundingBox())!
      expect(Math.abs(snap.y - show.y)).toBeLessThanOrEqual(1)
      const gap = await guide.evaluate(section =>
        section.parentElement!.nextElementSibling!.firstElementChild!.getBoundingClientRect().top - section.getBoundingClientRect().bottom)
      expect(gap).toBeLessThanOrEqual(12)
      await guide.getByText('吸附与参考线', { exact: true }).click()
      await palette.getByText('画板色彩', { exact: true }).click()
      await palette.getByLabel('目标屏幕色彩', { exact: true }).selectOption('3')
      await dock.getByRole('button', { name: '关闭编辑面板', exact: true }).click()
      await add(page, '文字')
      await openPanel.click()
      await expect(propertiesTab).toHaveAttribute('aria-selected', 'true')
      await expect(palette).toHaveJSProperty('open', true)
      await expect(palette.getByLabel('目标屏幕色彩', { exact: true })).toHaveValue('3')
      await expect(help.getByText('操作与快捷键', { exact: true })).toBeVisible()
      await expect(properties.getByRole('button', { name: '删除控件', exact: true })).toHaveCount(0)

      await controlsTab.click()
      const controls = page.getByRole('tabpanel', { name: '控件与图层', exact: true })
      const actions = controls.locator('.control-library + .control-selection-actions')
      await expect(actions).toHaveAttribute('aria-label', '所选控件操作')
      await expectFullWidthActions(actions)
      await expect(controls.getByRole('checkbox', { name: '锁定图层 文字', exact: true })).toBeVisible()
      await actions.getByRole('button', { name: '复制控件', exact: true }).click()
      await expect(controls.locator('.layer-row')).toHaveCount(2)
      await actions.getByRole('button', { name: '删除控件', exact: true }).click()
      await expect(controls.locator('.layer-row')).toHaveCount(1)
      await propertiesTab.click()
      await expect(palette).toHaveJSProperty('open', true)
      await expect(palette.getByLabel('目标屏幕色彩', { exact: true })).toHaveValue('3')
    })

    test('whole widget selection shares the properties heading with the layer controls', async ({ page }) => {
      await open(page, 'blank')
      await add(page, '表格')
      const cell = cellFrame(layout('table'), 1, 1)
      await tap(page, 20, 40)
      await tap(page, cell.x + cell.width / 2, cell.y + cell.height / 2)
      if (touch) await page.getByRole('button', { name: '打开编辑面板' }).click()
      const properties = page.locator('.properties')
      const heading = properties.locator('.properties-heading')
      const cellHeading = heading.getByRole('heading', { name: /^内容 ·/ })
      const select = heading.getByRole('button', { name: '选整个控件', exact: true })
      const layerOrder = heading.getByRole('group', { name: '图层顺序', exact: true })
      await expect(select).toBeVisible()
      const [headingBox, selectBox, orderBox] = await Promise.all([cellHeading.boundingBox(), select.boundingBox(), layerOrder.boundingBox()])
      expect(Math.abs(selectBox!.y - orderBox!.y)).toBeLessThanOrEqual(1)
      expect(selectBox!.x).toBeGreaterThanOrEqual(headingBox!.x + headingBox!.width)
      expect(orderBox!.x).toBeGreaterThanOrEqual(selectBox!.x + selectBox!.width)
      expect(await properties.evaluate(panel => panel.scrollWidth <= panel.clientWidth)).toBe(true)
      const content = properties.getByRole('textbox', { name: '富文本内容' })
      await content.fill('测试清空这一格')
      const background = properties.getByRole('combobox', { name: '背景填充', exact: true })
      await background.selectOption('transparent')
      await expect(background).toHaveValue('transparent')
      await properties.getByRole('button', { name: '清空单元格', exact: true }).click()
      await expect(content).toBeEmpty()
      await expect(cellHeading).toBeVisible()
      await select.click()
      await expect(heading.getByRole('heading', { name: '表格', exact: true })).toBeVisible()
      await expect(select).toHaveCount(0)
      await expect(layerOrder).toBeVisible()

      const typography = properties.getByRole('toolbar', { name: '控件文字格式' })
      const family = typography.getByRole('combobox', { name: '字体', exact: true })
      const size = typography.getByLabel('字号', { exact: true })
      const bold = typography.getByRole('button', { name: '加粗文字', exact: true })
      const [familyBox, sizeBox, boldBox] = await Promise.all([family.boundingBox(), size.boundingBox(), bold.boundingBox()])
      expect(Math.abs(familyBox!.y - sizeBox!.y)).toBeLessThanOrEqual(2)
      expect(Math.abs(boldBox!.y - sizeBox!.y)).toBeLessThanOrEqual(2)
      await expect(bold).toHaveAttribute('aria-pressed', 'false')
      await bold.click()
      await expect(bold).toHaveAttribute('aria-pressed', 'true')
      await bold.click()
      await expect(bold).toHaveAttribute('aria-pressed', 'false')

      await family.selectOption('InkTag Pixel Body')
      const pixelSize = typography.getByRole('combobox', { name: '字号', exact: true })
      await pixelSize.selectOption('18')
      await expect(pixelSize).toHaveValue('18')
      await pixelSize.selectOption('12')
      await expect(pixelSize).toHaveValue('12')
      await family.selectOption({ label: '黑体' })
      await expect(size).toHaveAttribute('type', 'number')
      await size.fill('18')
      await size.press('ArrowUp')
      await expect(size).toHaveValue('19')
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
  await page.getByRole('navigation', { name: '编辑面板', exact: true }).getByRole('tab', { name: '属性', exact: true }).click()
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
