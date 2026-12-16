import './layoutPreview.css'
import { mountLayoutPreviewShell } from './layoutPreviewShell'
import { calendarMonthRows, calendarRowExample, previewDateLimits, previewDateTime,
  previewDefaultTimestamp, previewReferenceTimestamp, previewTimestamp, type CalendarRows } from './layoutPreviewTime'

import {
  DEVICE_BLACK,
  DEVICE_RED,
  paintDevicePixelFrame,
  type DevicePixelFrame,
} from '../device-gui/devicePixelGfx'
import {
  currentNativeLayoutRevision,
  renderFirmwareNativePage,
} from '../device-gui/nativePageRenderer'

import {
  classifyLayout,
  layoutDefaultScaleQ8,
  layoutFamilyLabels,
  layoutPagesForRevision,
  layoutScaleLabel,
  layoutScreensForRevision,
  type LayoutFamily,
  type LayoutPage,
  type LayoutScreen,
} from './layoutPreviewModel'

type ScaleChoice = 'auto' | '100' | '125' | '150' | '175' | '200'
type PreviewVariant = 'base' | 'pro' | 'firmware'
type RendererView = 'browser' | 'native' | 'diff'

interface RenderManifest {
  schemaVersion: number
  layoutRevision: string
  renderer: string
  timestamp: number
  sourceSha256: Record<string, string>
  defaultGate: {
    renderPairs: number
    assetCount: number
    scalesByScreen: Record<string, number>
  }
  assets: RenderAsset[]
}

interface RenderAsset {
  file: string
  screen: string
  page: LayoutPage
  scalePercent: number
  variant: PreviewVariant
  width: number
  height: number
  sha256: string
  pixelSha256: string
  changedRegion: [number, number, number, number]
  audit?: {
    outsideDifferencePixels: number
    coveredFirmwareInkPixels: number
  }
}

mountLayoutPreviewShell()
const root = document.querySelector<HTMLDivElement>('#layout-preview')
if (!root) throw new Error('Missing #layout-preview')
// Historical gallery uses frozen C assets only, never a product V0 renderer.
type NativeLayoutRevision = 'v0' | 'v1'
const nativeLayoutRevisions: readonly NativeLayoutRevision[] = ['v1']
const rendererNames = { v0: 'retired', v1: 'inktag_gui_default' } as const
const routeName = /\/design\/layouts\/([^/]+)\.html$/.exec(window.location.pathname)?.[1]
const routeRevision = routeName === 'inktag_gui_default' ? 'v1' : routeName
if (routeRevision && !nativeLayoutRevisions.includes(routeRevision as NativeLayoutRevision)) {
  throw new RangeError(`Unsupported base layout revision: ${routeRevision}`)
}
const layoutRevision = (routeRevision ?? currentNativeLayoutRevision) as NativeLayoutRevision
const rendererName = rendererNames[layoutRevision]
document.title = `InkTag · ${rendererName}`
const isVersionedRoute = routeRevision !== undefined
const isFirmwareBaseline = layoutRevision === 'v0'
const assetRoot = isFirmwareBaseline ? '/layouts-generated' : '/layouts-generated/v1'
const layoutPages = layoutPagesForRevision(layoutRevision)
const layoutScreens = layoutScreensForRevision(layoutRevision)
const historyLinks = nativeLayoutRevisions.map((revision) => {
  const current = revision === currentNativeLayoutRevision ? ' · 当前方案' : ' · 已冻结'
  const active = revision === layoutRevision ? ' aria-current="page"' : ''
  return `<a href="/design/layouts/${rendererNames[revision]}.html"${active}>${rendererNames[revision]}${current}</a>`
}).join('')
const heading = `${rendererName} · ${isFirmwareBaseline ? '原版布局基线' : '日历、时钟与设备信息'}`

root.innerHTML = `
  <header class="design-header">
    <div class="design-header-copy">
      <span class="eyebrow">InkTag 0.3 · ${rendererName}</span>
      <h1>${heading}</h1>
      <nav class="layout-history" aria-label="布局历史版本">
        <span>历史版本</span>
        ${historyLinks}
        ${isVersionedRoute ? '<a href="/design/layouts.html">返回当前版本入口</a>' : `<span class="route-alias">当前入口指向 ${currentNativeLayoutRevision}</span>`}
      </nav>
    </div>
  </header>
  <section class="design-controls" aria-label="预览筛选">
    <div class="control-group"><span>页面</span><div class="segmented" id="page-filters"></div></div>
    <div class="control-group"><span>每周开始</span><div class="segmented" id="week-start-filters"></div></div>
    <div class="control-group"><span>月份示例</span><div class="segmented" id="row-filters"></div></div>
    <div class="control-group"><label for="preview-date">显示日期</label><input id="preview-date" type="date" min="${previewDateLimits.min}" max="${previewDateLimits.max}" required /></div>
    <div class="control-group"><label for="preview-time">显示时间</label><input id="preview-time" type="time" step="1" required /><button id="reset-time" type="button">恢复默认时间</button></div>
    <output id="calendar-row-status" aria-live="polite"></output>
    <div class="control-group"><label for="family-filter">布局档位</label><select id="family-filter"><option value="all">全部档位</option></select></div>
    <div class="control-group scale-control"><span>字体</span><div class="segmented" id="scale-filters"></div></div>
    <div class="control-group"><span>对照</span><div class="segmented" id="variant-filters"></div></div>
    <div class="control-group"><span>渲染</span><div class="segmented" id="renderer-filters"></div></div>
  </section>
  <section class="renderer-proof" id="renderer-proof" aria-live="polite">
    <span class="proof-dot"></span><strong>正在核对 C 渲染清单</strong><span id="renderer-status">载入 ${layoutRevision} manifest.json…</span>
  </section>
  <main id="preview-groups" class="preview-groups"></main>
  <footer class="design-footer">
    <strong>C 基准与浏览器实现彼此独立。</strong>
    <span>日期、时间按屏幕显示值输入，不附加浏览器时区偏移。自定义时间的 C 对照由本地开发服务器按需编译生成；缺失或失败会明确报错。当前使用 inktag_gui_default 生产实现。像素相同不代替实屏验证。</span>
  </footer>
`

const pageFilters = requireElement<HTMLDivElement>('#page-filters')
const weekStartFilters = document.querySelector<HTMLDivElement>('#week-start-filters')
const rowFilters = requireElement<HTMLDivElement>('#row-filters')
const dateInput = requireElement<HTMLInputElement>('#preview-date')
const timeInput = requireElement<HTMLInputElement>('#preview-time')
const rowStatus = requireElement<HTMLOutputElement>('#calendar-row-status')
const scaleFilters = requireElement<HTMLDivElement>('#scale-filters')
const variantFilters = requireElement<HTMLDivElement>('#variant-filters')
const rendererFilters = requireElement<HTMLDivElement>('#renderer-filters')
const familyFilter = requireElement<HTMLSelectElement>('#family-filter')
const previewGroups = requireElement<HTMLElement>('#preview-groups')
const rendererProof = requireElement<HTMLElement>('#renderer-proof')
const rendererStatus = requireElement<HTMLElement>('#renderer-status')
const dialog = requireElement<HTMLDialogElement>('#screen-dialog')
const dialogTitle = requireElement<HTMLElement>('#screen-dialog-title')
const dialogContent = requireElement<HTMLElement>('#screen-dialog-content')

let selectedPage: LayoutPage | 'all' = 'all'
let selectedWeekStart: 0 | 1 = 1
const query = new URLSearchParams(location.search)
if (!isFirmwareBaseline && query.get('weekStart') === '0') selectedWeekStart = 0
let selectedTimestamp = previewTimestamp(query.get('date') ?? '', query.get('time') ?? '') ?? previewDefaultTimestamp[layoutRevision]
let rowExample: CalendarRows | undefined
let selectedFamily: LayoutFamily | 'all' = 'all'
let selectedScale: ScaleChoice = 'auto'
let selectedVariant: PreviewVariant = isFirmwareBaseline ? 'firmware' : 'base'
let selectedRenderer: RendererView = isFirmwareBaseline ? 'native' : 'browser'
let renderAssets = new Map<string, RenderAsset>()
let manifestMessage = '载入固定时间 C 快照…'
let manifestAvailable = false
const datedAssets = new Map<string, Promise<string>>()

makeSegmentedButtons(pageFilters, [
  { id: 'all', label: '全部' },
  ...layoutPages.map((page) => ({ id: page.id, label: page.label })),
], selectedPage, (id) => {
  selectedPage = id as LayoutPage | 'all'
  renderGallery()
})

if (weekStartFilters) {
  makeSegmentedButtons(weekStartFilters, isFirmwareBaseline ? [
    { id: '1', label: '周一（v0 冻结）' },
  ] : [
    { id: '1', label: '周一' },
    { id: '0', label: '周日' },
  ], String(selectedWeekStart), (id) => {
    selectedWeekStart = id === '0' ? 0 : 1
    if (rowExample) selectedTimestamp = calendarRowExample(rowExample, selectedWeekStart, previewDateTime(selectedTimestamp).time)
    renderGallery()
  })
}

makeSegmentedButtons(rowFilters, [4, 5, 6].map(rows => ({ id: String(rows), label: `${rows} 行` })), '', id => {
  rowExample = Number(id) as CalendarRows
  selectedTimestamp = calendarRowExample(rowExample, selectedWeekStart, previewDateTime(selectedTimestamp).time)
  renderGallery()
})
for (const input of [dateInput, timeInput]) input.addEventListener('change', () => {
  const timestamp = previewTimestamp(dateInput.value, timeInput.value)
  if (timestamp === undefined || !dateInput.validity.valid || !timeInput.validity.valid) {
    rowStatus.textContent = '请输入有效的日期和时间；预览保留上一次有效值。'
    return
  }
  rowExample = undefined
  selectedTimestamp = timestamp
  renderGallery()
})
requireElement<HTMLButtonElement>('#reset-time').addEventListener('click', () => {
  selectedTimestamp = previewDefaultTimestamp[layoutRevision]
  rowExample = undefined
  renderGallery()
})

makeSegmentedButtons(scaleFilters, [
  { id: 'auto', label: '设备默认' },
  { id: '100', label: '100%' },
  { id: '125', label: '125%' },
  { id: '150', label: '150%' },
  { id: '175', label: '175%' },
  { id: '200', label: '200%' },
], selectedScale, (id) => {
  selectedScale = id as ScaleChoice
  renderGallery()
})

makeSegmentedButtons(variantFilters, isFirmwareBaseline ? [
  { id: 'firmware', label: '当前固件原图' },
] : [
  { id: 'base', label: 'base 标识' },
  { id: 'pro', label: 'Pro 标识' },
], selectedVariant, (id) => {
  selectedVariant = id as PreviewVariant
  renderGallery()
})

makeSegmentedButtons(rendererFilters, isFirmwareBaseline ? [{ id: 'native', label: '历史 C 基准' }] : [
  { id: 'browser', label: '浏览器绘制' },
  { id: 'native', label: 'C 基准' },
  { id: 'diff', label: '像素差异' },
], selectedRenderer, (id) => {
  selectedRenderer = id as RendererView
  renderGallery()
})

for (const [id, family] of Object.entries(layoutFamilyLabels) as Array<[LayoutFamily, typeof layoutFamilyLabels[LayoutFamily]]>) {
  const option = document.createElement('option')
  option.value = id
  option.textContent = family.label
  familyFilter.append(option)
}
familyFilter.addEventListener('change', () => {
  selectedFamily = familyFilter.value as LayoutFamily | 'all'
  renderGallery()
})

function renderGallery() {
  const { date, time } = previewDateTime(selectedTimestamp)
  dateInput.value = date
  timeInput.value = time
  const rows = calendarMonthRows(selectedTimestamp, selectedWeekStart)
  rowStatus.textContent = `本月 ${rows} 行${rows === 4 ? ' · 日历最少预留 5 行，末行留空' : ''}`
  rowFilters.querySelectorAll('button').forEach(button => button.classList.toggle('active', Number(button.dataset.value) === rows))
  const params = new URLSearchParams({ date, time, weekStart: String(selectedWeekStart) })
  const url = new URL(location.href)
  url.search = params.toString()
  history.replaceState(null, '', url)
  root!.querySelectorAll<HTMLAnchorElement>('.layout-history a').forEach(link => {
    const target = new URL(link.href)
    target.search = params.toString()
    link.href = target.toString()
  })
  rendererProof.classList.remove('verified', 'failed')
  rendererProof.querySelector('strong')!.textContent = isReferenceTime() ? (manifestAvailable ? 'C 快照已载入' : 'C 快照未就绪') : '当前显示时间'
  rendererProof.classList.toggle('verified', isReferenceTime() && manifestAvailable)
  rendererStatus.textContent = isReferenceTime() ? manifestMessage : `${date} ${time} · ${selectedRenderer === 'browser' ? '浏览器预览；切换 C 基准或像素差异可生成同一时间的真实 C 输出。' : '正在准备同一时间的 C 输出…'}`
  previewGroups.replaceChildren()
  const screens = layoutScreens.filter((screen) => selectedFamily === 'all' || classifyLayout(screen.width, screen.height) === selectedFamily)
  const pages = layoutPages.filter((page) => selectedPage === 'all' || page.id === selectedPage)
  for (const screen of screens) previewGroups.append(renderScreenGroup(screen, pages))
}

function renderScreenGroup(screen: LayoutScreen, pages: typeof layoutPages) {
  const familyId = classifyLayout(screen.width, screen.height)
  const family = layoutFamilyLabels[familyId]
  const scale = effectiveScale(screen)
  const section = document.createElement('section')
  section.className = 'screen-group'
  section.dataset.family = familyId
  section.innerHTML = `
    <header class="screen-group-header">
      <div><span class="resolution">${screen.width} × ${screen.height}</span><h2>${screen.label}</h2></div>
      <div class="screen-meta"><span>${family.code}</span><span>${screen.note}</span><span>native_ui_scale ${scale}%</span></div>
    </header>
  `
  const cards = document.createElement('div')
  cards.className = 'screen-cards'
  cards.style.setProperty('--preview-card-min', `${screen.width + 34}px`)
  for (const page of pages) cards.append(renderPreviewCard(screen, page.id, page.label, page.english, scale))
  section.append(cards)
  return section
}

function renderPreviewCard(screen: LayoutScreen, page: LayoutPage, label: string, english: string, scale: number) {
  const card = document.createElement('article')
  card.className = 'preview-card'
  const cardHeader = document.createElement('header')
  cardHeader.innerHTML = `<div><span>${english}</span><strong>${label}</strong></div><button type="button" aria-label="查看 ${screen.width} × ${screen.height} ${label}原始像素">1:1</button>`
  const stage = document.createElement('button')
  stage.type = 'button'
  stage.className = 'screen-stage'
  stage.style.setProperty('--preview-stage-height', `${Math.max(190, screen.height + 36)}px`)
  stage.setAttribute('aria-label', `放大查看 ${screen.width} × ${screen.height} ${label}`)
  const filename = assetFilename(screen, page, scale, selectedVariant)
  const browserFrame = isFirmwareBaseline ? null : renderFirmwareNativePage({
    width: screen.width,
    height: screen.height,
    page,
    nativeUiScale: nativeScaleEnum(scale),
    defaultMark: selectedVariant === 'base',
    edition: selectedVariant === 'pro' ? 'pro' : 'base',
    weekStart: selectedWeekStart,
    layoutRevision: 'v1',
    timestamp: selectedTimestamp,
  })
  const surface = selectedRenderer === 'native'
    ? createNativeImage(screen, label, scale, filename, card)
    : createPixelCanvas(browserFrame!, selectedRenderer === 'diff' ? 'difference-screen' : '')
  fitSurface(surface, screen)
  stage.append(surface)
  const footer = document.createElement('footer')
  const asset = renderAssets.get(filename)
  const usesFullWidthRegion = asset?.changedRegion?.[2] === screen.width
  const auditLabel = isFirmwareBaseline
    ? selectedVariant === 'base'
      ? `${usesFullWidthRegion ? 'base 底栏保留区' : 'base 标识保留区'} · 区外 ${asset?.audit?.outsideDifferencePixels ?? '—'} px`
      : '固件原始像素'
    : selectedVariant === 'pro'
      ? '黑色描边 InkTag Pro 标识'
      : '红色描边 InkTag 标识'
  const rendererLabel = selectedRenderer === 'browser'
    ? `${rendererName} 浏览器绘制`
    : selectedRenderer === 'native' ? isFirmwareBaseline ? 'C / DrawGUIEx' : 'C / inktag_gui_default.inc' : '浏览器 ↔ C'
  footer.innerHTML = `<span>${rendererLabel} · ${screen.width} × ${screen.height}</span><span>${selectedRenderer === 'diff' ? '正在逐像素比较…' : auditLabel}</span>`
  if (selectedRenderer === 'diff') {
    const status = footer.lastElementChild as HTMLElement
    const isDefaultScale = scale === Number(layoutScaleLabel(layoutDefaultScaleQ8(screen, layoutRevision)).replace('%', ''))
    const isDefaultGate = isReferenceTime() && isDefaultScale && (isFirmwareBaseline || page !== 'calendar' || selectedWeekStart === 1)
    void renderDifference(surface as HTMLCanvasElement, browserFrame!, filename, isDefaultGate, status, card)
  }
  const open = () => openDialog(surface, screen.width, screen.height, `${screen.label} · ${label} · ${scale}% · ${rendererLabel}`)
  stage.addEventListener('click', open)
  cardHeader.querySelector('button')?.addEventListener('click', open)
  card.append(cardHeader, stage, footer)
  return card
}

function effectiveScale(screen: LayoutScreen) {
  return selectedScale === 'auto'
    ? Number(layoutScaleLabel(layoutDefaultScaleQ8(screen, layoutRevision)).replace('%', ''))
    : Number(selectedScale)
}

function assetFilename(screen: LayoutScreen, page: LayoutPage, scale: number, variant: PreviewVariant) {
  const weekSuffix = !isFirmwareBaseline && page === 'calendar' ? `-week-${selectedWeekStart}` : ''
  return `${screen.id}-${page}-${scale}-${variant}${weekSuffix}.png`
}

function nativeScaleEnum(scale: number) {
  return ({ 100: 1, 125: 4, 150: 2, 175: 5, 200: 3 } as Record<number, number>)[scale] ?? 1
}

function createNativeImage(
  screen: LayoutScreen,
  label: string,
  scale: number,
  filename: string,
  card: HTMLElement,
) {
  const image = document.createElement('img')
  image.className = 'device-screen'
  image.width = screen.width
  image.height = screen.height
  image.alt = `${screen.width} × ${screen.height} ${label}，C 固件基准，设备字体 ${scale}%`
  void nativeAssetRoot().then(base => { image.src = `${base}/${filename}` }).catch(error => {
    card.classList.add('asset-missing')
    image.alt = String(error)
  })
  image.addEventListener('error', () => {
    card.classList.add('asset-missing')
    image.alt = `缺少精确渲染资源：${image.src}`
  })
  return image
}

function createPixelCanvas(frame: DevicePixelFrame, extraClass = '') {
  const canvas = document.createElement('canvas')
  canvas.className = `device-screen ${extraClass}`.trim()
  canvas.width = frame.width
  canvas.height = frame.height
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${frame.width} × ${frame.height} 浏览器设备像素渲染`)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is unavailable')
  paintDevicePixelFrame(context, frame)
  return canvas
}

function fitSurface(surface: HTMLElement, screen: LayoutScreen) {
  surface.style.width = `${screen.width}px`
  surface.style.height = `${screen.height}px`
}

function openDialog(source: HTMLImageElement | HTMLCanvasElement, width: number, height: number, title: string) {
  dialogTitle.textContent = title
  dialogContent.replaceChildren()
  if (source instanceof HTMLCanvasElement) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.className = 'dialog-screen'
    canvas.getContext('2d')?.drawImage(source, 0, 0)
    dialogContent.append(canvas)
  } else {
    const image = new Image(width, height)
    image.src = source.src
    image.alt = source.alt
    image.className = 'dialog-screen'
    dialogContent.append(image)
  }
  dialog.showModal()
}

async function renderDifference(
  canvas: HTMLCanvasElement,
  browserFrame: DevicePixelFrame,
  filename: string,
  isDefaultScale: boolean,
  status: HTMLElement,
  card: HTMLElement,
) {
  try {
    const nativePixels = await loadNativePixels(`${await nativeAssetRoot()}/${filename}`, browserFrame.width, browserFrame.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D is unavailable')
    const image = context.createImageData(browserFrame.width, browserFrame.height)
    let differencePixels = 0
    let minX = browserFrame.width
    let minY = browserFrame.height
    let maxX = -1
    let maxY = -1
    for (let index = 0; index < browserFrame.pixels.length; index += 1) {
      const browserPixel = browserFrame.pixels[index]!
      const nativePixel = nativePixels[index]!
      const differs = browserPixel !== nativePixel
      const offset = index * 4
      if (differs) {
        differencePixels += 1
        const x = index % browserFrame.width
        const y = Math.trunc(index / browserFrame.width)
        minX = Math.min(minX, x); minY = Math.min(minY, y)
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y)
        const browserIsRed = browserPixel === DEVICE_RED
        image.data[offset] = browserIsRed ? 214 : 103
        image.data[offset + 1] = 31
        image.data[offset + 2] = browserIsRed ? 74 : 184
      } else {
        const ink = browserPixel === DEVICE_BLACK ? 188 : browserPixel === DEVICE_RED ? 238 : 255
        image.data[offset] = ink
        image.data[offset + 1] = browserPixel === DEVICE_RED ? 211 : ink
        image.data[offset + 2] = browserPixel === DEVICE_RED ? 209 : ink
      }
      image.data[offset + 3] = 255
    }
    context.putImageData(image, 0, 0)
    status.textContent = differencePixels === 0
      ? `0 px 差异${isDefaultScale ? ' · 默认门禁通过' : ' · 检查通过'}`
      : `${differencePixels} px 差异 · (${minX}, ${minY})–(${maxX}, ${maxY})`
    card.classList.toggle('parity-failed', differencePixels !== 0)
  } catch (error) {
    card.classList.add('asset-missing')
    status.textContent = `比较失败：${error instanceof Error ? error.message : String(error)}`
  }
}

async function loadNativePixels(source: string, width: number, height: number) {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const value = new Image()
    value.onload = () => resolve(value)
    value.onerror = () => reject(new Error('C 基准资源缺失'))
    value.src = source
  })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas 2D is unavailable')
  context.imageSmoothingEnabled = false
  context.drawImage(image, 0, 0, width, height)
  const rgba = context.getImageData(0, 0, width, height).data
  const pixels = new Uint8Array(width * height)
  for (let index = 0; index < pixels.length; index += 1) {
    const offset = index * 4
    const red = rgba[offset]!
    const green = rgba[offset + 1]!
    const blue = rgba[offset + 2]!
    if (red === 255 && green === 255 && blue === 255) pixels[index] = 0
    else if (red === 23 && green === 26 && blue === 24) pixels[index] = DEVICE_BLACK
    else if (red === 200 && green === 45 && blue === 40) pixels[index] = DEVICE_RED
    else throw new Error(`C 基准包含非设备调色板像素 RGB(${red},${green},${blue})`)
  }
  return pixels
}

function makeSegmentedButtons(
  target: HTMLElement,
  options: ReadonlyArray<{ id: string; label: string }>,
  initial: string,
  onChange: (id: string) => void,
) {
  for (const option of options) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = option.label
    button.dataset.value = option.id
    button.className = option.id === initial ? 'active' : ''
    button.addEventListener('click', () => {
      target.querySelectorAll('button').forEach((item) => item.classList.toggle('active', item === button))
      onChange(option.id)
    })
    target.append(button)
  }
}

async function verifyRendererManifest() {
  try {
    const response = await fetch(`${assetRoot}/manifest.json`, { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const manifest = await response.json() as RenderManifest
    const expected = isFirmwareBaseline
      ? layoutScreens.length * layoutPages.length * 5 * 2
      : layoutScreens.length * 5 * 2 * (layoutPages.length + 1)
    const expectedRenderer = isFirmwareBaseline
      ? 'firmware/common/gui/inktag_gui.c::DrawGUIEx'
      : 'firmware/common/gui/inktag_gui_default.inc'
    if (manifest.schemaVersion !== 1 || manifest.layoutRevision !== layoutRevision || manifest.renderer !== expectedRenderer
      || manifest.timestamp !== previewReferenceTimestamp[layoutRevision] || manifest.assets.length < expected) {
      throw new Error(`渲染清单不完整（${manifest.assets.length}/${expected}+）`)
    }
    const expectedDefaultPairs = layoutScreens.length * layoutPages.length
    if (manifest.defaultGate?.renderPairs < expectedDefaultPairs || manifest.defaultGate?.assetCount < expectedDefaultPairs * 2) {
      throw new Error('默认字号布局门禁不完整')
    }
    for (const screen of layoutScreens) {
      const expectedScale = Number(layoutScaleLabel(layoutDefaultScaleQ8(screen, layoutRevision)).replace('%', ''))
      if (manifest.defaultGate.scalesByScreen[screen.id] !== expectedScale) {
        throw new Error(`默认字号映射不一致：${screen.id}`)
      }
    }
    const sourcePath = isFirmwareBaseline ? 'firmware/common/gui/inktag_gui.c' : 'firmware/common/gui/inktag_gui_default.inc'
    const sourceHash = manifest.sourceSha256[sourcePath]?.slice(0, 12)
    renderAssets = new Map(manifest.assets.map((asset) => [asset.file, asset]))
    manifestAvailable = true
    manifestMessage = `已载入 ${manifest.assets.length} 张 C 快照 · ${isFirmwareBaseline ? 'inktag_gui.c' : 'inktag_gui_default.inc'} ${sourceHash || 'hash unavailable'} · 切换“像素差异”实时核对当前选择`
    renderGallery()
  } catch (error) {
    manifestMessage = `无法验证固定时间快照：${error instanceof Error ? error.message : String(error)}`
    renderGallery()
  }
}

function isReferenceTime() { return selectedTimestamp === previewReferenceTimestamp[layoutRevision] }

function nativeRequestKey() {
  return new URLSearchParams({ revision: layoutRevision, timestamp: String(selectedTimestamp),
    weekStart: String(selectedWeekStart), scale: selectedScale, variant: selectedVariant }).toString()
}

function nativeAssetRoot(): Promise<string> {
  if (isReferenceTime() && manifestAvailable) return Promise.resolve(assetRoot)
  const key = nativeRequestKey()
  let request = datedAssets.get(key)
  if (!request) {
    request = fetch(`/__layout-preview?${key}`).then(async response => {
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('自定义 C 预览需要运行 npm run dev（Python / Pillow / WSL GCC）')
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`)
      const expected = new URLSearchParams(key)
      if (result.layoutRevision !== layoutRevision || String(result.timestamp) !== expected.get('timestamp')
        || String(result.weekStart) !== expected.get('weekStart') || result.scale !== expected.get('scale') || result.variant !== expected.get('variant')
        || !result.assetRoot?.startsWith('/layouts-generated/custom/')) throw new Error('C 快照时间或版本不匹配')
      return result.assetRoot as string
    })
    datedAssets.set(key, request)
  }
  return request.then(base => {
    if (nativeRequestKey() === key && selectedRenderer !== 'browser') {
      rendererProof.classList.add('verified')
      rendererProof.querySelector('strong')!.textContent = '同一时间的 C 输出已就绪'
      rendererStatus.textContent = `${previewDateTime(selectedTimestamp).date} ${previewDateTime(selectedTimestamp).time} · 当前时间的独立 C 输出，像素是否一致以各卡片比较为准。`
    }
    return base
  }, error => {
    datedAssets.delete(key)
    if (nativeRequestKey() === key && selectedRenderer !== 'browser') {
      rendererProof.classList.add('failed')
      rendererProof.querySelector('strong')!.textContent = '自定义 C 输出不可用'
      rendererStatus.textContent = error instanceof Error ? error.message : String(error)
    }
    throw error
  })
}

dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close()
})

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing ${selector}`)
  return element
}

renderGallery()
void verifyRendererManifest()
