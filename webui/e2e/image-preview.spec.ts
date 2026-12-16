import { devices, expect, test } from '@playwright/test'

const fixture = {
  name: 'preview.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=', 'base64'),
}

test.use({
  locale: 'zh-CN',
  launchOptions: {
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--disable-features=OverlayScrollbar,FluentOverlayScrollbar'],
  },
})

test('mobile image preview stays at the same scale near the scrollbar threshold and after returning', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 714 })
  await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
  await page.goto('/#/image')
  await page.addStyleTag({ content: '.image-viewport { width: 270px; } .image-viewport::-webkit-scrollbar { width: 16px; height: 16px; }' })
  await page.getByRole('combobox', { name: '分辨率', exact: true }).selectOption('240x240')
  await page.locator('input[type=file]').setInputFiles(fixture)
  const frame = page.locator('.image-device-frame')
  const sample = () => frame.evaluate(async element => {
    const widths = []
    for (let i = 0; i < 20; i++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      widths.push(element.getBoundingClientRect().width)
    }
    return [...new Set(widths)]
  })
  expect(await sample()).toEqual([240])
  await page.getByRole('button', { name: '放大预览', exact: true }).click()
  expect(await sample()).toEqual([300])
  await page.evaluate(() => { location.hash = '#/create' })
  await expect(page.getByRole('heading', { name: '创作', exact: true })).toBeVisible()
  await page.evaluate(() => { location.hash = '#/image' })
  expect(await sample()).toEqual([300])

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const heavy = (await page.getByLabel('重色模式').boundingBox())!
    const warm = (await page.getByLabel('暖色模式').boundingBox())!
    expect(heavy.y).toBe(warm.y)
    expect(heavy.x + heavy.width).toBeLessThan(warm.x)
  }
})

test.describe('mobile image controls', () => {
  test.use({ isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent })

  for (const deviceScaleFactor of [2, 3]) {
    test.describe(`with device pixel ratio ${deviceScaleFactor}`, () => {
      test.use({ deviceScaleFactor })

      test('uses native pixels when the preview fits and reports any scaling', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 })
        await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
        await page.goto('/#/image')
        await page.getByRole('combobox', { name: '分辨率', exact: true }).selectOption('768x552')
        await page.locator('input[type=file]').setInputFiles(fixture)

        const canvas = page.locator('canvas.dithered-layer')
        const scale = page.getByLabel('预览倍率', { exact: true })
        await expect(canvas).toHaveAttribute('width', '768')
        const pixelWidth = (await canvas.boundingBox())!.width * deviceScaleFactor
        if (deviceScaleFactor === 3) {
          expect(pixelWidth).toBeCloseTo(768, 0)
          expect((await canvas.boundingBox())!.height * deviceScaleFactor).toBeCloseTo(552, 0)
          await expect(scale).toBeHidden()
        } else {
          expect(pixelWidth).toBeLessThan(768)
          await expect(scale).toBeVisible()
          await expect(scale).toHaveText(`${Math.round(pixelWidth / 768 * 1000) / 10}%`)
        }

        await page.getByRole('button', { name: '放大预览', exact: true }).tap()
        const enlargedWidth = (await canvas.boundingBox())!.width * deviceScaleFactor
        expect(enlargedWidth).toBeCloseTo(pixelWidth * 1.25, 0)
        await expect(scale).toBeVisible()
        await expect(scale).toHaveText(`${Math.round(enlargedWidth / 768 * 1000) / 10}%`)
        await expect(canvas).toHaveAttribute('width', '768')
      })
    })
  }

  test('can scroll the page with a swipe on either side of the zoomed canvas', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
    await page.goto('/#/image')
    await page.locator('input[type=file]').setInputFiles(fixture)
    const viewport = page.locator('.image-viewport')
    await viewport.waitFor()
    const zoom = page.getByRole('button', { name: '放大预览', exact: true })
    for (let i = 0; i < 3; i++) await zoom.tap()

    const cdp = await context.newCDPSession(page)
    for (const side of [-1, 1]) {
      const scroll = await viewport.evaluate(element => {
        window.scrollBy({ top: element.getBoundingClientRect().top - 270, behavior: 'instant' })
        return window.scrollY
      })
      const box = (await viewport.boundingBox())!
      const x = Math.round(side === -1 ? box.x - 8 : box.x + box.width + 8)
      const y = Math.round(box.y + 110)
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.image-viewport') === null, { x, y })).toBe(true)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      try {
        for (const delta of [16, 32, 48, 64, 80]) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - delta }] })
        }
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scroll + 20)
      } finally {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
    }
  })

  test('uses the same preview scale inside and outside the canvas', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
    await page.goto('/#/image')
    await page.getByRole('combobox', { name: '分辨率', exact: true }).selectOption('400x300')
    const cropFixture = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 450
      canvas.height = 260
      const context = canvas.getContext('2d')!
      context.fillStyle = 'white'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.fillStyle = 'black'
      context.fillRect(48, 60, 104, 120)
      context.fillRect(240, 162, 124, 92)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    await page.locator('input[type=file]').setInputFiles({
      name: 'crop-geometry.png', mimeType: 'image/png', buffer: Buffer.from(cropFixture, 'base64'),
    })
    const frame = page.locator('.image-device-frame')
    const bleed = page.locator('.image-crop-bleed img')
    const rendered = frame.locator('canvas.dithered-layer')
    const png = () => rendered.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
    await expect(rendered).toHaveAttribute('width', '400')
    const cropped = await png()
    await page.getByRole('button', { name: '拉伸', exact: true }).tap()
    await expect.poll(async () => (await png()) !== cropped).toBe(true)
    const original = await png()
    const frameWidth = (await frame.boundingBox())!.width
    expect(frameWidth).toBeLessThan(400)
    expect((await bleed.boundingBox())!.width).toBeCloseTo(frameWidth, 0)

    await page.getByRole('button', { name: '放大预览', exact: true }).tap()
    const zoomedWidth = (await frame.boundingBox())!.width
    expect(zoomedWidth).toBeCloseTo(frameWidth * 1.25, 0)
    expect((await bleed.boundingBox())!.width).toBeCloseTo(zoomedWidth, 0)
    expect(await png() === original).toBe(true)

    await page.getByRole('slider', { name: '图片缩放', exact: true }).press('Home')
    await expect.poll(async () => (await png()) === original).toBe(false)
    expect((await frame.boundingBox())!.width).toBeCloseTo(zoomedWidth, 0)
    expect((await bleed.boundingBox())!.width).toBeCloseTo(zoomedWidth * .25, 0)
  })

  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
    test(`scrolls the canvas with the page and supports step buttons at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
      await page.goto('/#/image')
      await expect(page.getByRole('button', { name: 'NFC 传图', exact: true })).toHaveCount(0)
      await page.getByRole('combobox', { name: '分辨率', exact: true }).selectOption('400x300')
      await page.locator('input[type=file]').setInputFiles(fixture)
      const toolbar = page.locator('.image-preview-toolbar')
      const crop = page.locator('.image-crop-settings')
      const preview = page.locator('.image-viewport')
      const canvas = preview.locator('.original-layer')
      const turn = page.getByRole('button', { name: '旋转画布', exact: true })
      const previewZoom = page.getByRole('button', { name: '放大预览', exact: true })
      const zoom = page.getByRole('slider', { name: '图片缩放', exact: true })
      const contrast = page.getByRole('slider', { name: '对比度', exact: true })
      await expect(canvas).toHaveAttribute('width', '400')
      await expect(turn.locator('.lucide-rectangle-horizontal')).toBeVisible()
      await expect(turn).toHaveText('')
      const [toolbarBox, cropBox, turnBox, previewZoomBox, previewBox, contrastBox] = await Promise.all(
        [toolbar, crop, turn, previewZoom, preview, contrast].map(item => item.boundingBox()))
      expect(turnBox!.y).toBe(previewZoomBox!.y)
      expect(turnBox!.x).toBeGreaterThanOrEqual(previewZoomBox!.x + previewZoomBox!.width)
      expect(toolbarBox!.y + toolbarBox!.height).toBeLessThanOrEqual(cropBox!.y)
      expect(cropBox!.y + cropBox!.height).toBeLessThanOrEqual(previewBox!.y)
      expect(previewBox!.y + previewBox!.height).toBeLessThan(contrastBox!.y)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
      const row = toolbar.locator('.image-preview-actions')
      const rowBounds = (await row.boundingBox())!
      const labelBounds = (await row.getByText('画布调整', { exact: true }).boundingBox())!
      const compareBounds = (await row.locator('.compare-button').boundingBox())!
      const headingBounds = (await toolbar.locator('.image-preview-heading').boundingBox())!
      expect(labelBounds.x).toBeCloseTo(rowBounds.x, 0)
      const firstButton = (await row.locator(':scope > button').first().boundingBox())!
      expect(firstButton.x).toBeGreaterThan(labelBounds.x + labelBounds.width)
      expect(compareBounds.x + compareBounds.width).toBeCloseTo(rowBounds.x + rowBounds.width, 0)
      const previewTabs = (await row.getByRole('tablist').boundingBox())!
      expect(previewTabs.width).toBe(100)
      expect(rowBounds.width).toBeCloseTo(headingBounds.width, 0)
      await expect(row.getByLabel('预览倍率', { exact: true })).toBeVisible()
      const iconSize = viewport.width <= 350 ? 28 : 32
      for (const button of await row.locator(':scope > button').all()) {
        const bounds = (await button.boundingBox())!
        expect(bounds.width).toBe(iconSize)
        expect(bounds.height).toBe(iconSize)
      }
      const fit = crop.getByRole('group', { name: '图片适配方式' })
      const fitBounds = (await fit.boundingBox())!
      const cropTitleBounds = (await crop.getByRole('heading').boundingBox())!
      const controlsBounds = (await crop.locator('.image-crop-controls').boundingBox())!
      const actionsBounds = (await crop.locator('.crop-actions').boundingBox())!
      expect(fitBounds.x - cropTitleBounds.x - cropTitleBounds.width).toBeGreaterThanOrEqual(12)
      expect(fitBounds.width).toBe(previewTabs.width)
      expect(actionsBounds.x + actionsBounds.width).toBeCloseTo(controlsBounds.x + controlsBounds.width, 0)
      await expect(crop.locator('.crop-note')).toBeHidden()

      await turn.tap()
      await expect(canvas).toHaveAttribute('width', '300')
      await expect(canvas).toHaveAttribute('height', '400')
      await expect(turn.locator('.lucide-rectangle-vertical')).toBeVisible()
      await page.getByRole('button', { name: '向右旋转图片' }).tap()
      await expect(canvas).toHaveAttribute('width', '300')
      await page.getByRole('button', { name: '增大图片缩放' }).tap()
      await expect(zoom).toHaveValue('1.05')
      await page.getByRole('button', { name: '减小图片缩放' }).tap()
      await expect(zoom).toHaveValue('1')
      await page.getByRole('button', { name: '还原图片与画布位置' }).tap()
      await expect(zoom).toHaveValue('1')

      const initialY = (await preview.boundingBox())!.y
      const scrollDistance = await page.evaluate(async () => {
        const initialScroll = window.scrollY
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
        return window.scrollY - initialScroll
      })
      expect(scrollDistance).toBeGreaterThan(0)
      expect((await preview.boundingBox())!.y).toBeCloseTo(initialY - scrollDistance, 0)

      const up = page.getByRole('button', { name: '增大对比度' })
      const before = Number(await contrast.inputValue())
      await up.tap()
      await expect(contrast).toHaveValue((before + .1).toFixed(1))
      const step = (await up.boundingBox())!
      const nav = (await page.locator('.bottom-nav').boundingBox())!
      expect(step.y + step.height).toBeLessThanOrEqual(nav.y)
      expect(step.width).toBe(32)
      expect(step.height).toBe(32)
      await page.getByRole('button', { name: '减小对比度' }).tap()
      await expect(contrast).toHaveValue(String(before))
      await page.getByRole('combobox', { name: '抖动算法' }).selectOption('none')
      await expect(page.getByRole('button', { name: '增大抖动强度' })).toBeDisabled()
    })
  }
})

test('desktop image controls fit without an inner scrollbar and the preview fills the row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 650 })
  await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
  await page.goto('/#/image')
  const controls = page.locator('.image-settings')
  const preview = page.locator('.image-preview-panel')
  const controlContentHeight = () => controls.evaluate(element =>
    element.lastElementChild!.getBoundingClientRect().bottom - element.getBoundingClientRect().top)
  const expectPanelFitsControls = async () => {
    expect((await preview.boundingBox())!.height).toBeCloseTo(await controlContentHeight(), 0)
  }

  await expect(preview.getByRole('button', { name: /选择、拖入或粘贴图片/ })).toBeVisible()
  await expectPanelFitsControls()
  await page.getByRole('combobox', { name: '分辨率', exact: true }).selectOption('240x240')
  await page.locator('input[type=file]').setInputFiles(fixture)
  await expect(page.locator('.image-device-frame')).toBeVisible()
  const imageZoom = page.getByRole('slider', { name: '图片缩放', exact: true })
  await page.getByRole('button', { name: '增大图片缩放' }).click()
  await expect(imageZoom).toHaveValue('1.05')
  await page.getByRole('button', { name: '减小图片缩放' }).click()
  await expect(imageZoom).toHaveValue('1')
  await imageZoom.press('ArrowRight')
  await expect(imageZoom).toHaveValue('1.01')
  expect(await controls.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
  const height = (await preview.boundingBox())!.height
  expect(height).toBe((await controls.boundingBox())!.height)
  expect(height).toBeGreaterThan(500)
  expect((await preview.locator('.image-viewport').boundingBox())!.height).toBeGreaterThan(400)
  const zoom = page.getByRole('button', { name: '放大预览', exact: true })
  for (let i = 0; i < 8; i++) await zoom.click()
  expect((await preview.boundingBox())!.height).toBe(height)
  const viewport = preview.locator('.image-viewport')
  expect(await viewport.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)

  await page.setViewportSize({ width: 1280, height: 1100 })
  await expectPanelFitsControls()
  expect((await preview.boundingBox())!.height).toBe(height)

  await page.setViewportSize({ width: 1280, height: 650 })
  await page.getByLabel('暖色模式').scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  expect(await controls.evaluate(element => element.scrollTop)).toBe(0)
})

test('image loading errors keep the regular page gutters', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('inktag-getting-started-v1', 'seen'))
  await page.route('**/assets/ImagePage-*.js', route => route.abort())
  await page.goto('/#/image')
  const alert = page.getByRole('alert').filter({ hasText: '图片工具未能打开' })
  await expect(alert).toBeVisible()
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const main = (await page.getByRole('main').boundingBox())!
    const panel = (await alert.boundingBox())!
    expect(panel.x - main.x).toBeGreaterThanOrEqual(12)
    expect(main.x + main.width - panel.x - panel.width).toBeGreaterThanOrEqual(12)
  }
})
