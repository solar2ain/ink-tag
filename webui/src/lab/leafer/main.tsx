import { ControlPicker } from './ControlPicker'
import { WidgetDecoration } from './WidgetDecoration'
import type { Decoration } from '../../../../packages/inktag-editor-core/src/shape'
import { stickers, upgradeLegacyStickers } from './stickers'
import { bundledFontKey, ensureBundledFont } from '../../data/bundledFonts'
import { creationFontAssets, creationPixelFont, estimateCreationPpi, loadCreationFont, newControlTypography } from '../../data/creationFonts'
import { FeedbackNotice, useFeedbackMessage } from '../../components/FeedbackNotice'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { flushSync } from 'react-dom'
import * as engine from 'leafer-editor'
import { EditorCore, cellFrame, centeredCanvasOffset, gridWidget, kindOf, locked, maxEraserWidth, parseDocument, documentPageMode, canSendDocument, type Document, type PageMode, type Kind, type Point, type Selection } from '../../../../packages/inktag-editor-core/src/index'
import { templateDocument, labTemplates } from './templateLibrary'
import { nativeDocument, nativeRaster } from './nativeBridge'
import { resolveLabText } from './textBridge'
import { RichTextEditor } from './RichTextEditor'
import { layoutRuledNote } from './ruledNote'
import { CellInput, commitCellEdit } from './CellInput'
import { downloadBlob, downloadCanvasPng } from '../../download'
import { richTextRaster, clearTextRasterCache } from './richTextRenderer'
import { brandPreview, overlayBrandPreview } from './brandPreview'
import { mountScene } from './adapter'
import { CanvasImageCache, pastedImageFrame, readCanvasImage } from './imageRaster'
import { canvasClipboard, clipboardImage } from '../../clipboard'
import { expandedTextFrame, textCellLayout } from './textFit'
import { DeviceEffectDialog } from './DeviceEffectDialog'
import { UnsavedCanvasGuard } from './UnsavedCanvasGuard'
import { WeatherControls, defaultWeatherSource } from './WeatherPanel'
import { demoWeather, type WeatherData } from '../../../../packages/inktag-editor-core/src/weather'
import { parseHostScene } from '../../../../packages/inktag-editor-core/src/hostScene'
import { useViewport } from './useViewport'
import { Inspector } from './Inspector'
import { LayerList, LayerOrder } from './LayerList'
import { SelectionActions } from './SelectionTools'
import { DeviceControlPicker } from './DeviceControlPicker'
import { createDeviceControl } from './deviceControls'
import { createSlotCarousel } from './slotCarousel'
import { colorModes, inkColor, inksFor } from './palette'
import { ResizableEditorPanels } from '../../components/ResizableEditorPanels'
import { db, type PageKind } from '../../data/db'
import { documentKind } from '../../data/documentLibrary'
import { pageModeLabels, pageModeNotices, staticContentNotice } from '../../data/pageMode'
import { SaveDocumentDialog, type SaveDocumentChoice } from '../../components/SaveDocumentDialog'
import { SendCanvasDialog } from '../../components/SendCanvasDialog'
import { NfcOperationDialog } from '../../components/NfcOperationDialog'
import { inktagClient } from '../../protocol/client'
import { useDeviceStore } from '../../store/device'
import { canvasSizeForScreen } from '../../protocol/screen'
import { imageCanvasSize } from '../../image/orientation'
import { adaptFrameToSize } from '../../image/canvasFit'
import { isMobileDevice } from '../../layout'
import { useNfcOperation } from '../../nfc/useNfcOperation'
import { builtInScreenProfiles, findScreenProfileForDevice } from '../../data/screenProfiles'
import type { ImageSlotContentType } from '../../types'
import { ArrowLeft, Type, ImagePlus, Images, Table2, ListTodo, List, Undo2, Redo2, MousePointer2, Hand, Pencil, Eraser, ZoomIn, ZoomOut, Maximize2, Save, Download, Nfc, Send, LoaderCircle, Eye, CalendarDays, Clock3, QrCode, Minus, ChevronUp, ChevronDown, SquareDashedMousePointer, SlidersHorizontal, Trash2, Shapes, Sticker, Copy, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import '../../styles.css'
import '../../studio.css'
import './style.css'

const controls = [
  { kind: 'text', icon: Type, label: '文本框', shortcut: '文字' }, { kind: 'image', icon: ImagePlus, label: '图片框', shortcut: '图片' },
  { kind: 'table', icon: Table2, label: '表格', shortcut: '表格' }, { kind: 'todo', icon: ListTodo, label: '待办事项', shortcut: '待办' }, { kind: 'list', icon: List, label: '列表', shortcut: '列表' },
  { kind: 'qr', icon: QrCode, label: '二维码' }, { kind: 'line', icon: Minus, label: '分割线' },
] satisfies { kind: Exclude<Kind,'native' | 'stroke'>; icon: typeof Type; label: string; shortcut?: string }[]
type LabProps = { imageDraft?: string; initialTemplateId?: string; initialWidth?: number; initialHeight?: number; initialColor?: Document['colorMode']; initialPageMode?: PageMode; savedPageId?: string; sourceTemplateId?: string; embedded?: boolean }
const strokeWidths = [1, 2, 4, 8, 12, 16]
const eraserWidths = [8, 16, 24, 32, 48, maxEraserWidth]
type DrawGesture = { id: number; points: Point[]; width: number; erasing: boolean; frame?: number }
function templateName(id: string) { return labTemplates.find(item => item.id === id)?.name || (id === 'blank' ? '空白页面' : '我的页面') }
type CanvasSize = Pick<Document, 'width' | 'height'>
function CanvasSizeDialog({ current, target, fits, close }: { current: CanvasSize; target: CanvasSize; fits: boolean; close: (resize: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} className="confirmation-dialog canvas-size-dialog" aria-modal="true" aria-labelledby="canvas-size-title"
    onCancel={event => { event.preventDefault(); close(false) }}>
    <header><h2 id="canvas-size-title">切换画板尺寸？</h2></header>
    <p>设备屏幕为 {target.width} × {target.height}，当前画板为 {current.width} × {current.height}。</p>
    <p>{fits ? '切换后，原有内容会保持大小并居中。' : '现有内容居中后会超出设备尺寸。请先调整内容位置或大小。'}</p>
    <footer><button type="button" className="button secondary" autoFocus onClick={() => close(false)}>保持原画板</button>
      <button type="button" className="button primary" disabled={!fits} onClick={() => close(true)}>切换到设备尺寸</button></footer>
  </dialog>
}
export function Lab({ imageDraft, initialTemplateId = 'calendar-native', initialWidth, initialHeight, initialColor, initialPageMode = 'static', savedPageId, sourceTemplateId, embedded = false }: LabProps) {
  const [core, setCore] = useState(() => {
    const document: Document = (initialTemplateId === 'blank' || savedPageId || sourceTemplateId) && initialWidth && initialHeight
      ? { version: 1, width: initialWidth, height: initialHeight, widgets: [], pageMode: initialPageMode, colorMode: 2, footerInset: 0 }
      : templateDocument(initialTemplateId, initialWidth, initialHeight)
    return new EditorCore(initialColor ? { ...document, colorMode: initialColor } : document)
  })
  const [, refresh] = useState(0)
  const savedSnapshot = useRef(JSON.stringify(core.doc))
  const draftKey = imageDraft ? `image-${imageDraft}` : JSON.stringify([initialTemplateId, initialWidth, initialHeight, initialColor, initialPageMode, savedPageId, sourceTemplateId])
  const [notice, setNotice, noticeRevision] = useFeedbackMessage('')
  const [template, setTemplate] = useState(initialTemplateId)
  const [pageName, setPageName] = useState(() => templateName(initialTemplateId))
  const [pageKind, setPageKind] = useState<PageKind>(() => documentKind({ templateId: initialTemplateId }))
  const [saveDialog, setSaveDialog] = useState(false)
  const [restoreState, setRestoreState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [readyCore, setReadyCore] = useState<EditorCore>()
  const restoring = restoreState === 'loading'
  const outputReady = restoreState === 'ready' && readyCore === core
  const pageMode = documentPageMode(core.doc), dynamic = pageMode !== 'static'
  const deviceReady = outputReady && canSendDocument(core.doc)
  const deviceBlockReason = dynamic ? pageModeNotices[pageMode] : canSendDocument(core.doc) ? '' : staticContentNotice
  const showPageModeNotice = restoreState === 'ready' && Boolean(deviceBlockReason)
  const ownTemplateId = useRef<string | undefined>(undefined)
  const [pageId] = useState(() => savedPageId || `canvas-${crypto.randomUUID()}`)
  const [mobilePanel, setMobilePanel] = useState<'controls' | 'properties' | null>(null)
  const lastMobilePanel = useRef<'controls' | 'properties'>('controls')
  const initialMobilePanel = core.selectedWidgets.length ? 'properties' : lastMobilePanel.current
  const openMobilePanel = (panel = initialMobilePanel) => { lastMobilePanel.current = panel; setMobilePanel(panel) }
  const [sendDialog, setSendDialog] = useState(false)
  const nfc = useNfcOperation()
  const showNfcSend = !isMobileDevice(navigator)
  const [effectDialog, setEffectDialog] = useState(false)
  const [editingCell, setEditingCell] = useState<Selection | null>(null)
  const [pointerActive, setPointerActive] = useState(false)
  const [additiveModifier, setAdditiveModifier] = useState(false)
  const [weatherData, setWeatherData] = useState<WeatherData>()
  const weatherRef = useRef<WeatherData|undefined>(undefined)
  const updateWeather = (data?:WeatherData) => {weatherRef.current=data;setWeatherData(data);scene.current?.render()}
  const [imageRequest,setImageRequest] = useState<{id:string;nonce:number}>()
  const screen = useDeviceStore(state => state.screen)
  const deviceId = useDeviceStore(state => state.deviceId)
  const connection = useDeviceStore(state => state.connection)
  const [handledScreen, setHandledScreen] = useState('')
  useEffect(() => { if (connection !== 'connected') setHandledScreen('') }, [connection])
  const connectingDevice = connection === 'selecting' || connection === 'connecting'
  const activation = useDeviceStore(state => state.activation)
  const readingOrientation = useDeviceStore(state => state.capabilities.imageReadingOrientation)
  const [brandSaving,setBrandSaving]=useState(false)
  const brandVisible = useDeviceStore(state => state.brandVisible)
  const [drawTool, setDrawTool] = useState<'brush' | 'eraser' | null>(null)
  const [brushColor, setBrushColor] = useState('#000000')
  const [brushWidth, setBrushWidth] = useState(2)
  const [eraserWidth, setEraserWidth] = useState(32)
  const drawCanvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef<DrawGesture | null>(null)
  const host = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<engine.Leafer | undefined>(undefined)
  const scene = useRef<ReturnType<typeof mountScene> | undefined>(undefined)
  const viewport = useViewport(core.doc.width, core.doc.height, {
    hit: (point, radius) => core.isBlank(point, radius),
    click: () => { core.deselect(); scene.current?.render(); refresh(n => n + 1) },
  }, showPageModeNotice)
  const redraw = () => { scene.current?.render(); refresh(n => n + 1) }
  const act = (fn: () => unknown) => { const message = fn(); if (typeof message === 'string') setNotice(message); redraw() }
  const drawableHeight = core.doc.height - (core.doc.footerInset ?? 18)
  const effectiveName = pageName.trim() || templateName(template)
  const colorLabel = colorModes.find(mode => mode.value === (core.doc.colorMode ?? 2))?.label.split(' · ')[0] || '三色'
  const strokeWidth = drawTool === 'eraser' ? eraserWidth : brushWidth
  const drawPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(core.doc.width - 1, Math.round((event.clientX - bounds.left) * core.doc.width / bounds.width))),
      y: Math.max(0, Math.min(drawableHeight - 1, Math.round((event.clientY - bounds.top) * drawableHeight / bounds.height))) }
  }
  const showDrawGesture = (canvas: HTMLCanvasElement, point: Point, previous?: Point) => {
    const ctx = canvas.getContext('2d')!
    ctx.beginPath()
    if (drawTool === 'eraser') {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.arc(point.x, point.y, (drawing.current?.width ?? eraserWidth) / 2, 0, Math.PI * 2)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 3 / viewport.view.zoom
      ctx.stroke()
      ctx.strokeStyle = '#167566'
      ctx.lineWidth = 1 / viewport.view.zoom
      ctx.stroke()
    } else if (previous) {
      ctx.strokeStyle = inkColor(brushColor, core.doc.colorMode)
      ctx.lineWidth = strokeWidth; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      ctx.moveTo(previous.x, previous.y); ctx.lineTo(point.x, point.y); ctx.stroke()
    } else {
      ctx.fillStyle = inkColor(brushColor, core.doc.colorMode)
      ctx.arc(point.x, point.y, strokeWidth / 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const clearDrawOverlay = () => {
    const canvas = drawCanvas.current
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
  }
  const flushErasing = (active: DrawGesture) => {
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    active.frame = undefined
    const points = active.points
    active.points = points.slice(-1)
    if (core.eraseStroke(points, active.width)) scene.current?.render()
  }
  const finishDrawing = (event: React.PointerEvent<HTMLCanvasElement>, commit: boolean) => {
    const active = drawing.current
    if (!active || active.id !== event.pointerId) return
    event.stopPropagation()
    drawing.current = null
    if (active.erasing && commit) {
      active.points.push(drawPoint(event))
      flushErasing(active)
    } else if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (active.erasing) act(() => core.finishErasing(commit))
    else if (commit) act(() => core.addStroke(active.points, inkColor(brushColor, core.doc.colorMode), active.width))
    if (active.erasing && commit && event.pointerType !== 'touch' && event.currentTarget.matches(':hover')) {
      showDrawGesture(event.currentTarget, drawPoint(event))
    } else clearDrawOverlay()
  }
  useLayoutEffect(() => {
    clearDrawOverlay()
    return () => {
      const active = drawing.current
      if (!active) return
      drawing.current = null
      if (active.frame !== undefined) cancelAnimationFrame(active.frame)
      if (active.erasing && core.finishErasing(false)) scene.current?.render()
    }
  }, [core, drawTool])
  const selectPointer = () => { setDrawTool(null); viewport.setHand(false) }
  const addToCanvas = (create: () => unknown) => { selectPointer(); act(create) }
  const devicePanelSize = screen && canvasSizeForScreen(screen)
  const panelSize = devicePanelSize && imageCanvasSize(core.doc.width, core.doc.height, devicePanelSize)
  const matchesPanel = panelSize?.width === core.doc.width && panelSize.height === core.doc.height
  const screenKey = connection === 'connected' && deviceId && devicePanelSize ? `${deviceId}:${devicePanelSize.width}x${devicePanelSize.height}` : ''
  // Follow the connected panel once. A manual palette change (or Undo) then stays in effect.
  const panelColor = colorModes.find(mode => mode.value === screen?.color)?.value
  useEffect(() => {
    if (!embedded || !outputReady || !screenKey || !panelColor) return
    if ((core.doc.colorMode ?? 2) !== panelColor) {
      core.change(doc => { doc.colorMode = panelColor })
      scene.current?.render()
      refresh(n => n + 1)
    }
  }, [core, embedded, outputReady, screenKey, panelColor])
  const resizePrompt = embedded && outputReady && screenKey && screenKey !== handledScreen && !matchesPanel && !saveDialog && !effectDialog && !sendDialog && !nfc.operation ? panelSize : null
  const panelPpi = matchesPanel && screen
    ? estimateCreationPpi(screen.width, screen.height, Number(findScreenProfileForDevice(builtInScreenProfiles, screen)?.size))
    : estimateCreationPpi(core.doc.width, core.doc.height)
  const proConnected = connection==='connected' && activation.phase==='active' && activation.edition==='advanced'
  const saveBrand = async (visible:boolean) => {
    setBrandSaving(true)
    try { await inktagClient.setBrandVisible(visible) }
    catch(error) { setNotice(error instanceof Error ? error.message : String(error)) }
    finally { setBrandSaving(false) }
  }
  const addSticker = (sticker:typeof stickers[number]) => {
    if (core.doc.widgets.length >= 200) return setNotice('画板最多可添加 200 个控件。')
    addToCanvas(()=>{
      core.add('sticker')
      Object.assign(core.selected!,{name:sticker.name,stickerId:sticker.id})
    })
    setMobilePanel(null)
  }
  const [picker,setPicker]=useState<'shape'|'sticker'|null>(null)
  const addShape = (decoration:Decoration) => {
    if (core.doc.widgets.length >= 200) return setNotice('画板最多可添加 200 个控件。')
    addToCanvas(()=>{
      core.add('shape')
      core.selected!.decoration=decoration
    })
    setMobilePanel(null)
  }
  const addControl = (kind: typeof controls[number]['kind'], content?: string, size?: {width:number; height:number}) => {
    if (core.doc.widgets.length >= 200) return setNotice('画板最多可添加 200 个控件。')
    const defaults = !dynamic && ['text', 'list', 'todo', 'table'].includes(kind)
      ? newControlTypography(core.doc.width, core.doc.height) : undefined
    addToCanvas(() => {
      core.add(kind, defaults?.typography, defaults?.widthScale)
      // Populate the new widget before redraw so one undo removes the entire paste.
      const widget = core.selected!
      if (kind === 'text' && !dynamic) widget.cells[0][0].richText!.wrap = true
      if (kind === 'image' && content) {
        if (size) Object.assign(widget, pastedImageFrame(size.width, size.height, core.doc.width, drawableHeight))
        widget.image = content
        widget.imageDither = 'auto'
      } else if (kind === 'text' && content) {
        const cell = widget.cells[0][0]
        if (pageMode === 'dynamic' && content === '{{yearProgress}}') {
          widget.name = '年度进度条'
          widget.style.fontId = undefined
          widget.style.fontFamily = 'sans-serif'
        }
        if (pageMode === 'dynamic' && content.includes('{{countdownDays}}')) widget.name = '日期倒计时'
        cell.text = content
        cell.richText!.runs = [{ text: content }]
        const frame = expandedTextFrame(core.doc, widget, cell.richText!)
        if (frame) Object.assign(widget, frame)
        else if (!dynamic && core.doc.widgets.length === 1) {
          const height = Math.min(core.doc.height - (core.doc.footerInset ?? 18),
            Math.ceil(textCellLayout(widget, cell.richText!, 0, 0, pageMode).height))
          if (height > widget.height) {
            widget.height = height
            widget.y = 0
          }
        }
      }
    })
  }
  const addNative = (page: 'calendar' | 'clock') => addToCanvas(() => {
    if (!dynamic) return staticContentNotice
    const source = nativeDocument(page,core.doc.width,core.doc.height).widgets.find(w => w.native?.role === page)!
    let id = `${page}-1`, i = 1; while (core.doc.widgets.some(w => w.id === id)) id = `${page}-${++i}`
    const widget = { ...source, id, height: Math.min(source.height,core.doc.height - (core.doc.footerInset ?? 18) - source.y) }
    core.change(doc => doc.widgets.push(widget)); core.select(id)
  })
  const selectionForEditing = () => {
    const selection=core.selection, widget=core.selected
    if (selection && widget && kindOf(widget)==='text' && !widget.hostWeather && !core.multiple)
      return {id:selection.id, row:0, col:0}
    return selection
  }
  const beginInlineEdit = () => {
    const w = core.selected, s = selectionForEditing()
    if (!w || !s || locked(w) || w.hostWeather || core.multiple || core.multiSelect) return
    if (kindOf(w) === 'image' && !w.imageSlots) {
      setImageRequest({ id: w.id, nonce: Date.now() })
      setMobilePanel('properties')
    } else if (s.row !== undefined && s.col !== undefined && w.cells[s.row]?.[s.col]) {
      flushSync(() => setEditingCell({ ...s }))
    }
  }
  const editFirstGridCell = () => {
    const w = core.selected
    if (!w || !gridWidget(w)) return
    act(() => { core.selection = { id: w.id, row: 0, col: 0 } })
    setMobilePanel(null)
    beginInlineEdit()
  }
  const duplicateSelection = () => { core.copy(); core.paste() }
  const onStageControlPointerDown = (event: React.PointerEvent) => {
    event.stopPropagation()
    scene.current?.interruptPointer()
  }
  const deleteSelection = () => {
    const w = core.selected, s = core.selection
    if (s?.cells) return
    if (w && s?.row !== undefined && s.col !== undefined && ['table', 'todo', 'list'].includes(kindOf(w))) core.updateCellAt(s, '')
    else core.remove()
  }
  const canMount = readyCore === core && viewport.size.width > 0
  useLayoutEffect(() => {
    if (!canMount || !host.current) return
    const canvas = new engine.Leafer({ view: host.current!, width: viewport.size.width, height: viewport.size.height,
      move: { disabled: true }, zoom: { disabled: true }, pointer: { longPressTime: 500 } })
    canvasRef.current = canvas; scene.current = mountScene(engine, canvas, core, interacting => { setPointerActive(interacting); refresh(n => n + 1) }, viewport.view.zoom, nativeRaster, resolveLabText,richTextRaster,
      (width,height)=>brandPreview(useDeviceStore.getState(),width,height,core.doc.colorMode??2),false,
      new CanvasImageCache(()=>scene.current?.render(),error=>setNotice(error.message)),()=>weatherRef.current ?? {...demoWeather(),label:core.doc.weatherSource?.label??defaultWeatherSource.label}, undefined, beginInlineEdit)
    scene.current.viewport(viewport.view)
    return () => { scene.current?.destroy(); scene.current = undefined; canvas.destroy(); canvasRef.current = undefined }
  }, [core, canMount])
  useEffect(() => { scene.current?.render() }, [activation, brandVisible, connection, screen, readingOrientation])
  useLayoutEffect(() => { canvasRef.current?.resize(viewport.size) }, [viewport.size])
  useLayoutEffect(() => { scene.current?.viewport(viewport.view) }, [viewport.view])
  const displayFontKey = bundledFontKey(JSON.stringify(core.doc))
  const pixelAssetsKey = (pageMode==='static' ? creationFontAssets(core.doc) : []).join(' ')
  useEffect(() => {
    const loaded = () => { if (scene.current) { clearTextRasterCache(); redraw() } }
    document.fonts.addEventListener('loadingdone', loaded)
    return () => document.fonts.removeEventListener('loadingdone', loaded)
  }, [core])
  useEffect(() => {
    if (restoring) return
    let active = true
    const fonts = pixelAssetsKey ? creationFontAssets(core.doc).map(loadCreationFont) : []
    if (displayFontKey) fonts.push(ensureBundledFont(displayFontKey))
    void Promise.allSettled(fonts).then(results => {
      if (!active) return
      clearTextRasterCache()
      const failure = results.find(result => result.status === 'rejected')
      if (failure) setNotice(failure.reason instanceof Error ? failure.reason.message : String(failure.reason))
      if (scene.current) redraw()
      setReadyCore(core)
    })
    return () => { active = false }
  }, [core, restoring, pixelAssetsKey, displayFontKey])
  const s = selectionForEditing(), w = core.selected
  const cell = w && !w.hostWeather && !locked(w) && !core.multiple && !core.multiSelect && s?.row !== undefined && s.col !== undefined ? w.cells[s.row]?.[s.col] : undefined
  const frame = w && cell ? cellFrame(w, s!.row!, s!.col!) : undefined
  const inlineEditing = Boolean(frame && editingCell && editingCell.id === s?.id &&
    editingCell.row === s?.row && editingCell.col === s?.col)
  const { stage, panY } = viewport
  useLayoutEffect(() => {
    const visible = window.visualViewport
    if (!inlineEditing || !visible || !document.documentElement.classList.contains('mobile-layout')) return
    let scheduled = 0
    const reveal = () => {
      scheduled = 0
      const area = stage.current?.getBoundingClientRect()
      const editor = stage.current?.querySelector('.cell-editor')
      const focus = document.activeElement
      if (!area || !editor || !editor.contains(focus)) return
      const top = Math.max(area.top, visible.offsetTop) + 8
      const bottom = Math.min(area.bottom, visible.offsetTop + visible.height) - 12
      if (bottom <= top) return
      let target = editor.getBoundingClientRect()
      if (target.height > bottom - top) {
        // A tall note may not fit above the keyboard. Keep the active line visible.
        const selection = window.getSelection()
        if (selection?.rangeCount && editor.contains(selection.focusNode)) {
          const caret = selection.getRangeAt(0).getBoundingClientRect()
          if (caret.height > 0) target = caret
        }
      }
      const offset = target.height > bottom - top || target.top < top ? top - target.top
        : target.bottom > bottom ? bottom - target.bottom : 0
      if (Math.abs(offset) >= 1) panY(offset)
    }
    const schedule = () => { if (!scheduled) scheduled = requestAnimationFrame(reveal) }
    schedule()
    visible.addEventListener('resize', schedule)
    visible.addEventListener('scroll', schedule)
    document.addEventListener('selectionchange', schedule)
    return () => {
      cancelAnimationFrame(scheduled)
      visible.removeEventListener('resize', schedule)
      visible.removeEventListener('scroll', schedule)
      document.removeEventListener('selectionchange', schedule)
    }
  }, [inlineEditing, editingCell, stage, panY])
  const gridSelection = Boolean(w && !core.multiple && gridWidget(w))
  const pickingCells = Boolean(s?.cells)
  const batchCount = pickingCells ? core.gridCells.length : 0
  const gridUnit = w && kindOf(w)==='table' ? '单元格' : '条目'
  const showSelectionTools = !pointerActive && !drawTool && !viewport.panning && !viewport.dragging && !additiveModifier && !core.multiSelect && Boolean(w && !core.selectionLocked)
  const wholeGrid = gridSelection && !frame && !pickingCells
  const wholeTable = wholeGrid && kindOf(w!) === 'table'
  const imageActions = w && !core.multiple && kindOf(w) === 'image' && !w.imageSlots
  const qrActions = w && !core.multiple && kindOf(w) === 'qr'
  const actionsWidth = 268
  const shapeActions = w && !core.multiple && kindOf(w)==='shape'
  const actionsHeight = shapeActions ? 136 : wholeGrid ? 184 : qrActions ? 122 : imageActions ? 100 : 52
  const bounds = core.selectionBounds ?? w
  const above = viewport.view.y + (bounds?.y ?? 0) * viewport.view.zoom - actionsHeight - 6
  const below = viewport.view.y + ((bounds?.y ?? 0) + (bounds?.height ?? 0)) * viewport.view.zoom + 6
  const { view, size: stageSize } = viewport
  const frameLeft = frame ? view.x + frame.x * view.zoom : 0
  const frameTop = frame ? view.y + frame.y * view.zoom : 0
  const menuWidth = Math.min(280, stageSize.width - 16)
  const menuHeight = 160
  const widgetLeft = view.x + (w?.x ?? 0) * view.zoom
  const widgetRight = widgetLeft + (w?.width ?? 0) * view.zoom
  const sideLeft = widgetRight + menuWidth + 14 <= stageSize.width ? Math.max(8, widgetRight + 6)
    : widgetLeft - menuWidth - 6 >= 8 ? Math.min(widgetLeft - menuWidth - 6, stageSize.width - menuWidth - 8) : null
  const clampMenuTop = (y: number) => Math.max(8, Math.min(stageSize.height - menuHeight - 8, y))
  const menuFrame = gridSelection ? w : frame
  const menuLeft = menuFrame ? view.x + menuFrame.x * view.zoom : 0
  const menuTop = menuFrame ? view.y + menuFrame.y * view.zoom : 0
  const menuBelow = Math.max(8, menuTop + (menuFrame?.height ?? 0) * view.zoom + 6)
  const menuAbove = Math.min(stageSize.height - 8, menuTop - 6)
  const aboveSpace = menuAbove - 8, belowSpace = stageSize.height - 8 - menuBelow
  const textMenuPosition = sideLeft !== null
    ? { left: sideLeft, top: clampMenuTop(menuTop) }
    : { left: Math.max(8, Math.min(stageSize.width - menuWidth - 8, menuLeft)),
        top: clampMenuTop(belowSpace < menuHeight && aboveSpace > belowSpace ? menuAbove - menuHeight : menuBelow) }
  const clippedText = sendDialog && core.doc.widgets.some(widget => {
    if (kindOf(widget) !== 'text' || widget.hostWeather) return false
    if (widget.noteRows !== undefined) {
      const note = layoutRuledNote(widget)
      return note.hiddenRows > 0 || note.tooWide
    }
    const content = widget.cells[0][0].richText
    return content && textCellLayout(widget, content, 0, 0, pageMode).overflow
  })
  const closeInline = () => setEditingCell(null)
  const commitCell = (target: Selection, value: string, next?: 'tab' | 'row') => {
    act(() => commitCellEdit(core, target, value, next))
    setEditingCell(next && core.selection?.id === target.id ? { ...core.selection } : null)
  }
  const openSave = () => { if (outputReady) setSaveDialog(true) }
  const openSend = async () => {
    if (connectingDevice) return
    if (connection !== 'connected') {
      if (!navigator.bluetooth) { setNotice('当前浏览器不支持蓝牙连接。'); return }
      await inktagClient.connect({ onlyInkTag: true })
      const status = useDeviceStore.getState().connection
      if (status === 'error') setNotice('连接设备失败，请重试。')
      if (status !== 'connected' && status !== 'connecting') return
    }
    try { await inktagClient.waitForPasswordAuthorization() } catch { return }
    const current = useDeviceStore.getState()
    if (current.connection !== 'connected') return
    if (!current.screen) { setNotice('尚未读取设备屏幕配置，请稍后再试。'); return }
    if (embedded) {
      const physical = canvasSizeForScreen(current.screen)
      const target = imageCanvasSize(core.doc.width, core.doc.height, physical)
      if ((core.doc.width !== target.width || core.doc.height !== target.height) &&
          handledScreen !== `${current.deviceId}:${physical.width}x${physical.height}`) return
    }
    setSendDialog(true)
  }
  const save = async (choice: SaveDocumentChoice) => {
    // A failed/missing source never authorizes replacing its existing page ID.
    if (!outputReady) return false
    try {
      const document = JSON.stringify(core.doc)
      let preview: string | undefined
      try { preview = (await exportCanvas(choice.target === 'template')).toDataURL('image/png') } catch { /* The editable document can still be saved. */ }
      if (document !== JSON.stringify(core.doc)) preview = undefined
      const record = { templateId: template, name: choice.name, kind: choice.kind,
        width: core.doc.width, height: core.doc.height, document, preview, updatedAt: Date.now() }
      if (choice.target === 'template') {
        const id = ownTemplateId.current ?? `template-${crypto.randomUUID()}`
        await db.templates.put({ ...record, id }); ownTemplateId.current = id
        setNotice('模板已保存到「创作 · 我的模板」（不上传设备）')
      } else {
        await db.pages.put({ ...record, id: pageId })
        setNotice(preview ? '页面已保存到本机资源库（不上传设备）' : '页面已保存，预览暂未生成（不上传设备）')
      }
      await db.canvasDrafts.delete(draftKey)
      savedSnapshot.current = document
      setPageName(choice.name); setPageKind(choice.kind)
      refresh(n => n + 1)
      return true
    } catch { setNotice('保存失败：浏览器存储空间不足，请减少图片大小。'); return false }
  }
  const exportCanvas = async (includeDeviceMark = false) => {
    const png = await scene.current?.exportPng(includeDeviceMark)
    if (!png) throw new Error('画板尚未准备完成')
    const bitmap = await createImageBitmap(png)
    try {
      if (bitmap.width !== core.doc.width || bitmap.height !== core.doc.height) throw new Error('导出尺寸与画板不一致')
      const target = document.createElement('canvas')
      target.width = bitmap.width; target.height = bitmap.height
      const context = target.getContext('2d')
      if (!context) throw new Error('无法读取导出画布')
      context.drawImage(bitmap, 0, 0)
      return target
    } finally { bitmap.close() }
  }
  const sendNfc = () => nfc.run('NFC 发送', {
    kind: 'image',
    prepareFrame: async screen => {
      const canvas = await exportCanvas()
      const context = canvas.getContext('2d')
      if (!context) throw new Error('无法读取导出画布')
      return adaptFrameToSize(context.getImageData(0, 0, canvas.width, canvas.height), screen)
    },
  })
  const download = async () => {
    try {
      const target = await exportCanvas()
      await downloadCanvasPng(target, `${effectiveName}.png`)
      setNotice(dynamic ? '已导出预览 PNG，仅包含当前画面，不会自动更新。' : 'PNG 已按原始分辨率导出，设备标识占位不包含在图片中。')
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)) }
  }
  const exportHost = () => {
    try {
      const value=JSON.stringify(parseHostScene(JSON.stringify(core.doc)),null,2)
      if(new Blob([value]).size>8*1024*1024)throw new Error('原稿超过 8 MiB，请缩小图片后再导出')
      downloadBlob(new Blob([value],{type:'application/json'}),`${effectiveName}.inktag.json`)
      setNotice('原稿已导出。CLI：inktag host import <原稿文件> --config weather.toml；任务默认关闭。')
    } catch(error) {setNotice(error instanceof Error?error.message:'主机原稿导出失败')}
  }
  const restore = async (cancelled: () => boolean) => {
    try {
      const record = sourceTemplateId ? await db.templates.get(sourceTemplateId) : await db.pages.get(pageId)
      if (!record) throw new Error('saved document missing')
      const original = parseDocument(record.document)
      if (original.width !== record.width || original.height !== record.height || original.width !== core.doc.width || original.height !== core.doc.height) throw new Error('page geometry mismatch')
      const draft = await db.canvasDrafts.get(draftKey).catch(() => undefined)
      let source = record, doc = original
      if (draft && draft.updatedAt > record.updatedAt) {
        try {
          const candidate = parseDocument(draft.document)
          if (candidate.width === original.width && candidate.height === original.height) {source=draft;doc=candidate}
        } catch { /* An unreadable draft never blocks a valid saved page or rewrites either record. */ }
      }
      await upgradeLegacyStickers(doc)
      if (cancelled()) return
      setCore(new EditorCore(doc)); setTemplate(record.templateId)
      savedSnapshot.current = JSON.stringify(original)
      setPageName(source.name || templateName(record.templateId))
      setPageKind(documentKind(source))
      setNotice(source === draft ? '已恢复本机暂存草稿，尚未保存为页面' : sourceTemplateId ? '已从模板创建独立页面，原模板不会被修改' : '已打开本地页面')
      setRestoreState('ready')
    } catch {
      if (cancelled()) return
      setRestoreState('failed')
      setNotice('原稿未能读取或格式不兼容，保存、导出和发送已禁用。请返回资源库后重试，原稿不会被覆盖。')
    }
  }
  useEffect(() => {
    let disposed = false
    if (savedPageId || sourceTemplateId) void restore(() => disposed)
    else void db.canvasDrafts.get(draftKey).then(async record => {
      if (!record || disposed) return
      if (savedSnapshot.current !== JSON.stringify(core.doc)) { setNotice('已开始编辑，未覆盖暂存草稿。'); return }
      const doc = parseDocument(record.document)
      if (doc.width !== core.doc.width || doc.height !== core.doc.height) return
      await upgradeLegacyStickers(doc)
      if (disposed || savedSnapshot.current !== JSON.stringify(core.doc)) return
      setCore(new EditorCore(doc)); setPageName(record.name); setPageKind(documentKind(record)); if (!imageDraft) setNotice('已恢复本机草稿')
    }).catch(() => { if (!disposed) setNotice('草稿未能读取；原草稿保留，请勿关闭未保存的修改。') }).finally(() => { if(!disposed)setRestoreState('ready') })
    return () => { disposed = true }
  }, [savedPageId, sourceTemplateId])
  const dirty = outputReady && savedSnapshot.current !== JSON.stringify(core.doc)
  const copiedWidgets = useRef('')
  useLayoutEffect(() => {
    if (!outputReady) return
    let pending = 0
    const type = 'application/x-inktag-widgets'
    const copy = (event: ClipboardEvent) => {
      const data = canvasClipboard(event)
      if (!data || !core.selected || core.selectionLocked || !window.getSelection()?.isCollapsed) return
      core.copy()
      copiedWidgets.current = String(Date.now())
      data.setData(type, copiedWidgets.current)
      event.preventDefault()
    }
    const paste = async (event: ClipboardEvent) => {
      const data = canvasClipboard(event)
      if (!data) return
      const file = clipboardImage(data)
      const text = data.getData('text/plain').replace(/\r\n?/g, '\n')
      const internal = copiedWidgets.current && data.getData(type) === copiedWidgets.current
      if (!file && !text && !internal) return
      event.preventDefault()
      const request = ++pending
      if (file) {
        const selected = core.selected
        const target = selected && kindOf(selected) === 'image' && !selected.imageSlots &&
          !core.multiple && !locked(selected) ? selected : undefined
        const doc = core.doc
        try {
          const image = await readCanvasImage(file)
          if (pending !== request || core.doc !== doc || core.selected !== selected) return
          if (target) {
            if (!core.multiple && !locked(target)) act(() => core.setImage(image.url, target.id))
          } else addControl('image', image.url, image)
        } catch (error) {
          if (pending === request) setNotice(error instanceof Error ? error.message : '图片读取失败，请重试。')
        }
      } else if (internal) {
        addToCanvas(() => core.paste())
      } else if (text.length > 10000) {
        setNotice('文本框最多支持 10000 个字符，请分段粘贴。')
      } else {
        // The first text on a blank canvas can precede loading its pixel font.
        const doc = core.doc
        if (!dynamic) {
          const { typography } = newControlTypography(doc.width, doc.height)
          const font = creationPixelFont(typography.fontFamily)
          if (font) {
            try { await loadCreationFont(font.asset) }
            catch (error) {
              if (pending === request) setNotice(error instanceof Error ? error.message : '字体加载失败。')
              return
            }
          }
        }
        if (pending === request && core.doc === doc) addControl('text', text)
      }
    }
    window.addEventListener('copy', copy)
    window.addEventListener('paste', paste)
    return () => {
      pending++
      window.removeEventListener('copy', copy)
      window.removeEventListener('paste', paste)
    }
  }, [core, outputReady, dynamic])
  useLayoutEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return
      if ((event.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) {
        if(!event.isComposing&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();(event.target as HTMLElement).blur();openSave()}
        return
      }
      const mod = event.ctrlKey || event.metaKey, k = event.key.toLowerCase()
      let action: (() => unknown) | undefined
      if (mod && k === 'z') action = () => event.shiftKey ? core.redo() : core.undo()
      else if (mod && k === 'y') action = () => core.redo()
      else if (mod && k === 's') action = openSave
      else if (mod && k === 'd') action = duplicateSelection
      else if (mod && k === 'a') action = () => core.selection?.cells ? core.selectAllGridCells() : core.selectAll()
      else if (mod && k === 'g') action = () => event.shiftKey ? core.ungroup() : core.group()
      else if (mod && event.shiftKey && k === 'l') action = () => core.setLocked(!core.selectionLocked)
      else if (event.key === 'Escape') action = () => core.selection?.cells ? core.endGridSelection() : core.deselect()
      else if (['Delete', 'Backspace'].includes(event.key)) action = deleteSelection
      else if (!mod && k === 'h') action = () => { setDrawTool(null); viewport.setHand(true) }
      else if (!mod && k === 'v') action = selectPointer
      else if (event.key.startsWith('Arrow')) {
        const step = event.shiftKey ? 10 : 1
        action = () => core.nudge(event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0,
          event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0)
      }
      if (action) { event.preventDefault(); act(action) }
    }
    const trackModifier = (event: KeyboardEvent) => {
      if (['Shift', 'Control', 'Meta'].includes(event.key)) setAdditiveModifier(event.shiftKey || event.ctrlKey || event.metaKey)
    }
    const resetModifier = () => setAdditiveModifier(false)
    window.addEventListener('keydown', key)
    window.addEventListener('keydown', trackModifier)
    window.addEventListener('keyup', trackModifier)
    window.addEventListener('blur', resetModifier)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keydown', trackModifier)
      window.removeEventListener('keyup', trackModifier)
      window.removeEventListener('blur', resetModifier)
    }
  }, [core, outputReady])
  return <main className={`editor-page leafer-lab${embedded ? ' leafer-embedded' : ''}${mobilePanel ? ` mobile-panel-${mobilePanel}` : ''}`}>
    <header className="native-template-header">
      <Link to="/create" className="icon-button" aria-label="返回模板" title="返回模板"><ArrowLeft /></Link>
      <div className="native-template-title"><strong>{effectiveName}</strong><span title={panelPpi ? `估算 ${Math.round(panelPpi)} PPI` : undefined}>{core.doc.width} × {core.doc.height} · {colorLabel} · {pageModeLabels[pageMode]}</span></div>
      <button className="button secondary" aria-label="保存作品" title={outputReady ? '保存为页面或模板' : restoreState === 'failed' ? '原稿读取失败，请返回资源库重试' : '正在准备画板'} disabled={!outputReady} onClick={openSave}><Save /><span>保存</span></button>
      <button className="button secondary" aria-label="下载 PNG" title="下载 PNG" disabled={!outputReady} onClick={() => void download()}><Download /><span>PNG</span></button>
      <button className="button secondary" aria-label="设备效果预览" title="设备效果预览" disabled={!outputReady} onClick={() => setEffectDialog(true)}><Eye /><span>设备效果</span></button>
      <button className="button primary canvas-ble-send" aria-label="蓝牙发送" title={deviceBlockReason || (connectingDevice ? '正在连接设备' : '通过蓝牙发送当前画面')} disabled={!deviceReady || connectingDevice} aria-busy={connectingDevice} onClick={() => void openSend()}>{connectingDevice ? <LoaderCircle className="spin" /> : <Send />}<span>蓝牙发送</span></button>
      {showNfcSend && <button className="button secondary canvas-nfc-send" aria-label="NFC 发送"
        title={deviceBlockReason || '通过 NFC 读卡器直接刷新屏幕'} disabled={!deviceReady || nfc.operation?.busy}
        onClick={() => void sendNfc()}><Nfc /><span>NFC 发送</span></button>}
    </header>
    {showPageModeNotice && <p className="page-mode-notice" role="note">{pageMode === 'dynamic' ? '仅本机预览，可保存或导出 PNG。暂不支持写入设备。' : pageMode === 'host-dynamic' ? '导出任务后，由在线主机通过蓝牙定时更新。' : deviceBlockReason}</p>}
    <nav className="canvas-view-toolbar lab-toolbar" aria-label="画板工具栏">
      <div className="lab-toolbar-row lab-toolbar-primary">
        <div className="tools lab-mode-tools"><button aria-label="选择" aria-pressed={!viewport.hand && !drawTool} onClick={selectPointer}><MousePointer2 /><span>选择</span></button><button aria-label="平移" aria-pressed={viewport.hand && !drawTool} onClick={() => { setDrawTool(null); viewport.setHand(true) }}><Hand /><span>平移</span></button><button aria-label="画笔" title="画笔" aria-pressed={drawTool === 'brush'} onClick={() => { viewport.setHand(false); setDrawTool('brush') }}><Pencil aria-hidden="true" /><span>画笔</span></button><button aria-label="橡皮" title="橡皮" aria-pressed={drawTool === 'eraser'} onClick={() => { viewport.setHand(false); setDrawTool('eraser') }}><Eraser strokeWidth={2.5} aria-hidden="true" /><span>橡皮</span></button></div>
        <div className="tools lab-history-tools" role="group" aria-label="编辑历史"><button className="icon-button" aria-label="撤销" title="撤销" disabled={!core.canUndo} onClick={() => act(() => core.undo())}><Undo2 /></button><button className="icon-button" aria-label="重做" title="重做" disabled={!core.canRedo} onClick={() => act(() => core.redo())}><Redo2 /></button></div>
        <div className="tools zoom-tools" role="group" aria-label="缩放">
          <button aria-label="缩小视图" title="缩小视图" onClick={() => viewport.zoom(1 / 1.2)}><ZoomOut /></button>
          <button className="zoom-reset" aria-label="原始大小" title="恢复到 1:1" onClick={() => viewport.fit(1)}>{Math.round(viewport.view.zoom * 100)}%</button>
          <button aria-label="放大视图" title="放大视图" onClick={() => viewport.zoom(1.2)}><ZoomIn /></button>
          <button aria-label="适应画板" title="适应画板" onClick={() => viewport.fit()}><span className="zoom-wide-label">适应</span><Maximize2 className="zoom-compact-icon" /></button>
          <button className="icon-button" aria-label={core.doc.width > core.doc.height ? '切换为竖版' : '切换为横版'}
            title={core.doc.width > core.doc.height ? '切换为竖版' : '切换为横版'}
            disabled={!outputReady || core.doc.width === core.doc.height || core.doc.width < 48}
            onClick={() => { closeInline(); act(() => core.swapCanvasOrientation()) }}>
            {core.doc.width > core.doc.height ? <RectangleVertical /> : <RectangleHorizontal />}
          </button>
        </div>
      </div>
      <div className="mobile-control-shortcuts" role="group" aria-label="快捷添加控件">
        {controls.filter(item => item.shortcut).map(item => <button key={item.kind} type="button"
          aria-label={`添加${item.label}`} title={`添加${item.label}`} disabled={!outputReady}
          onClick={() => { addControl(item.kind); setMobilePanel(null) }}><item.icon /><span>{item.shortcut}</span></button>)}
        <button type="button" aria-label="添加形状" disabled={!outputReady} onClick={()=>setPicker('shape')}><Shapes/><span>形状</span></button>
        <button type="button" aria-label="添加贴纸" disabled={!outputReady} onClick={()=>setPicker('sticker')}><Sticker/><span>贴纸</span></button>
      </div>
      {pageMode==='host-dynamic'&&<div className="lab-toolbar-row host-task-toolbar"><button disabled={!outputReady} onClick={exportHost}>导出主机任务</button><span>需在 CLI 中启用</span></div>}
      {drawTool && <div className="lab-toolbar-row lab-toolbar-options">
        <div className="tools draw-options">
          {drawTool === 'brush' && <div className="draw-swatches" role="group" aria-label="画笔颜色">{inksFor(core.doc.colorMode).map(ink => <button key={ink.color} className="draw-swatch" aria-label={`画笔颜色 ${ink.name}`} title={ink.name} aria-pressed={inkColor(brushColor, core.doc.colorMode) === ink.color} onClick={() => setBrushColor(ink.color)}><i style={{ background: ink.color }} /></button>)}</div>}
          <div className="draw-sizes" role="group" aria-label={drawTool === 'eraser' ? '橡皮粗细' : '画笔粗细'}>{(drawTool === 'eraser' ? eraserWidths : strokeWidths).map(width => <button key={width} className="draw-size" aria-label={`${drawTool === 'eraser' ? '橡皮' : '画笔'} ${width} 像素`} title={`${width} px`} aria-pressed={strokeWidth === width} onClick={() => drawTool === 'eraser' ? setEraserWidth(width) : setBrushWidth(width)}><i style={{ width: Math.min(15, Math.max(3, width + 1)), height: Math.min(15, Math.max(3, width + 1)) }} /><small>{width}</small></button>)}</div>
        </div>
      </div>}
    </nav>
    <ResizableEditorPanels className="editor-layout">
      <aside id="canvas-mobile-controls" className="editor-tools lab-tools" role={mobilePanel ? 'tabpanel' : undefined}
        aria-labelledby={mobilePanel ? 'canvas-tab-controls' : undefined}>
        <h2>添加控件</h2><div className="control-library">{pageMode==='dynamic' && <><button onClick={() => { addNative('calendar'); setMobilePanel(null) }}><CalendarDays />日历</button><button onClick={() => { addNative('clock'); setMobilePanel(null) }}><Clock3 />时钟</button>
        <DeviceControlPicker add={id => {if (!dynamic) return; addToCanvas(() => {const widget=createDeviceControl(id,core.doc);core.change(doc=>doc.widgets.push(widget));core.select(widget.id);return `已添加${widget.name}`});setMobilePanel(null)}} />
        <button onClick={() => {addToCanvas(() => {const widget=createSlotCarousel(core.doc);core.change(doc=>doc.widgets.push(widget));core.select(widget.id);return '已添加图槽轮播（仅配置预览）'});setMobilePanel(null)}}><Images />图槽轮播</button></>}
        {pageMode === 'dynamic' && <>
          <button onClick={() => { addControl('text', '离{{countdownName}}还有{{countdownDays}}天'); setMobilePanel(null) }}><CalendarDays />日期倒计时</button>
          <button onClick={() => { addControl('text', '{{yearProgress}}'); setMobilePanel(null) }}><Minus />年度进度条</button>
        </>}
        {controls.map(item => <button key={item.kind} onClick={()=>{addControl(item.kind);setMobilePanel(null)}}><item.icon />{item.label}</button>)}
        <button onClick={()=>setPicker('shape')}><Shapes/>形状</button>
        <button onClick={()=>setPicker('sticker')}><Sticker/>贴纸</button>
        {pageMode==='host-dynamic'&&<WeatherControls core={core} act={addToCanvas}/>}</div>
        <SelectionActions core={core} act={act}/>
        <LayerList core={core} act={act} />
        <div className="locked">{proConnected ? <label className="brand-checkbox">
          <input type="checkbox" checked={brandVisible!==false} disabled={brandSaving || brandVisible===null}
            onChange={e=>void saveBrand(e.target.checked)}/>InkTag 标识
        </label> : <>InkTag 标识<small>Basic · 设备固定标识</small></>}</div><p>双击编辑，拖动边角缩放。</p></aside>
      <div className="lab-canvas-workspace">
      <div ref={viewport.stage} className={`stage ${viewport.panning || viewport.dragging ? 'panning' : ''} ${viewport.overBlank ? 'blank-pan' : ''}`} {...viewport.handlers}>
        {!canMount && <div className="canvas-startup" role="status">正在准备画板</div>}
        <div className="canvas-host" ref={host} aria-label={canMount ? '创作画板' : undefined}
          onContextMenu={event => event.preventDefault()} onPointerDownCapture={() => {
          const active = document.activeElement
          if (active instanceof HTMLElement && active.closest('.cell-editor')) active.blur()
        }} />
        {w && showSelectionTools && !frame && !pickingCells && <div className={`canvas-widget-actions${wholeGrid ? ' whole-grid-actions' : ''}`} data-stage-control role="toolbar"
          aria-label={wholeTable ? '整张表格快捷操作' : core.multiple ? '所选控件快捷操作' : `${w.name}快捷操作`}
          style={{ left: Math.max(8, Math.min(viewport.size.width - actionsWidth - 8, viewport.view.x + (core.selectionBounds?.x ?? w.x) * viewport.view.zoom)),
            top: Math.max(8, Math.min(viewport.size.height - actionsHeight - 8, above >= 8 ? above : below)) }}
          onPointerDown={onStageControlPointerDown}>
          {qrActions && <textarea maxLength={10000} aria-label="画布二维码内容" rows={2} placeholder="输入二维码内容" value={w.cells[0][0].text}
            onFocus={e => { if (e.target.value === 'https://inktag.dev') e.target.select() }}
            onChange={e => act(() => core.updateCellAt({id:w.id,row:0,col:0},e.target.value))}/>}
          {shapeActions && <WidgetDecoration core={core} act={act} compact/>}
          {wholeGrid && <>
            <RichTextEditor key={w.id} core={core} act={act} canvas part="format"
              actions={wholeTable && <label className="whole-grid-border">线条<select aria-label="整表线条"
                value={inkColor(w.style.borderColor ?? '#191919', core.doc.colorMode)}
                onChange={event => act(() => core.updateStyle({ borderColor: event.target.value }))}>
                {inksFor(core.doc.colorMode).map(ink => <option key={ink.color} value={ink.color}>{ink.name}</option>)}
              </select></label>}/>
            {!wholeTable && <button onClick={editFirstGridCell}>编辑格子</button>}
            <div className="grid-counts">{(['row','col'] as const).map(axis => {
              if (axis === 'col' && !wholeTable) return null
              const count = axis === 'row' ? w.cells.length : w.cells[0].length
              const name = wholeTable ? axis === 'row' ? '行' : '列' : '项'
              return <div key={axis}><button aria-label={`减少一${name}`} disabled={count <= 1} onClick={() => act(() => core.structure(axis, true))}>−</button>
                <span>{count} {name}</span>
                <button aria-label={`增加一${name}`} disabled={count >= 30} onClick={() => act(() => core.structure(axis))}>＋</button></div>
            })}</div>
          </>}
          {imageActions && <><button onClick={beginInlineEdit}>{w.image ? '更换图片' : '添加图片'}</button>
            {w.image && <><button aria-pressed={w.imageFit !== 'cover'} onClick={() => act(() => core.fitImage('fit'))}>完整显示</button>
              <button aria-pressed={w.imageFit === 'cover'} onClick={() => act(() => core.fitImage('cover'))}>铺满</button></>}</>}
          <div className="widget-order"><LayerOrder core={core} act={act}/>
          <button type="button" aria-label="复制控件" title="复制控件" onClick={()=>act(duplicateSelection)}><Copy size={15}/></button>
          <button aria-label="删除所选控件" title="删除所选控件" onClick={() => act(deleteSelection)}><Trash2 size={15} /></button></div>
        </div>}
        {drawTool && <canvas ref={drawCanvas} className="draw-input-layer" data-tool={drawTool} aria-label={drawTool === 'eraser' ? '橡皮擦画布' : '自由画笔画布'}
          width={core.doc.width} height={drawableHeight}
          style={{ left: viewport.view.x, top: viewport.view.y, width: core.doc.width * viewport.view.zoom, height: drawableHeight * viewport.view.zoom }}
          onPointerDown={event => {
            if (event.button !== 0 || drawing.current) return
            event.stopPropagation()
            const point = drawPoint(event)
            const active = { id: event.pointerId, points: [point], width: strokeWidth, erasing: drawTool === 'eraser' }
            drawing.current = active
            event.currentTarget.setPointerCapture(event.pointerId)
            if (active.erasing) {
              core.startErasing()
              flushErasing(active)
            }
            showDrawGesture(event.currentTarget, point)
          }}
          onPointerMove={event => {
            event.stopPropagation()
            const active = drawing.current
            const point = drawPoint(event)
            if (!active) {
              if (drawTool === 'eraser' && event.pointerType !== 'touch') showDrawGesture(event.currentTarget, point)
              return
            }
            if (active.id !== event.pointerId) return
            const previous = active.points.at(-1)!
            if ((point.x === previous.x && point.y === previous.y) || (!active.erasing && active.points.length >= 1024)) return
            active.points.push(point)
            if (active.erasing && active.frame === undefined) active.frame = requestAnimationFrame(() => flushErasing(active))
            showDrawGesture(event.currentTarget, point, previous)
          }}
          onPointerLeave={() => { if (drawTool === 'eraser' && !drawing.current) clearDrawOverlay() }}
          onPointerUp={event => finishDrawing(event, true)} onPointerCancel={event => finishDrawing(event, false)}
          onLostPointerCapture={event => finishDrawing(event, false)} />}
        {(frame || batchCount > 0) && showSelectionTools && !inlineEditing && <div className="canvas-text-popover" data-stage-control role="region"
          aria-label={pickingCells ? `批量编辑${gridUnit}` : gridSelection ? '单元格样式' : '文字样式'}
          style={textMenuPosition}
          onPointerDown={onStageControlPointerDown}>
          {pickingCells && <div className="grid-format-heading">
            <span role="status">已选 {batchCount} {gridUnit==='单元格' ? '格' : '项'}</span>
            <button type="button" onClick={()=>act(()=>core.endGridSelection())}>完成</button>
          </div>}
          <RichTextEditor key={pickingCells ? `${s!.id}-batch` : `${s!.id}-${s!.row}-${s!.col}`} core={core} act={act} canvas part="format"
            actions={!pickingCells && <div className="canvas-format-actions" role="group" aria-label="内容操作">
              <button aria-label="编辑文字" title="编辑文字" onClick={beginInlineEdit}><Pencil size={15} /></button>
              {gridSelection && <button aria-label={kindOf(w!) === 'table' ? '选中整张表格' : '选整个控件'} title={kindOf(w!) === 'table' ? '选中整张表格' : '选整个控件'} onClick={() => act(() => core.select(w!.id))}><SquareDashedMousePointer size={15} /></button>}
              <button type="button" aria-label="复制控件" title="复制控件" onClick={()=>act(duplicateSelection)}><Copy size={15}/></button>
              <button aria-label={gridSelection ? '清空单元格' : '删除所选控件'} title={gridSelection ? '清空单元格' : '删除所选控件'}
                onClick={() => act(deleteSelection)}><Trash2 size={15} /></button>
            </div>}/>
          {!pickingCells && <>
            <LayerOrder core={core} act={act}/>
            {gridSelection && <div className="grid-gesture-hint">
              <span className="grid-mouse-hint">按住 Shift 点选{gridUnit}</span>
              <span className="grid-touch-hint">长按{gridUnit}开始多选</span>
            </div>}
          </>}
        </div>}
        {frame && inlineEditing && !viewport.panning && <div
          className="cell-editor" data-stage-control onPointerDown={onStageControlPointerDown}
          style={{ left: frameLeft, top: frameTop, width: frame.width * viewport.view.zoom, height: frame.height * viewport.view.zoom,
            fontSize: (cell?.style?.fontSize ?? w!.style.fontSize) * view.zoom,
            textAlign: cell?.style?.align ?? w!.style.align ?? 'center' }}>
          {cell?.richText || kindOf(w!) === 'text' ? <RichTextEditor key={`${s!.id}-${s!.row}-${s!.col}`} core={core} act={act} canvas part="input" close={closeInline} zoom={view.zoom} />
            : <CellInput key={`${s!.id}-${s!.row}-${s!.col}`} text={cell!.text} selection={{ ...s! }} commit={commitCell} close={closeInline} />}
        </div>}
      </div>
      <nav className="mobile-panel-dock" aria-label="编辑面板">
        {!mobilePanel && <button className="mobile-multi-select" aria-label="多选图层" aria-pressed={core.multiSelect} onClick={() => { setDrawTool(null); viewport.setHand(false); act(() => { core.multiSelect = !core.multiSelect; if (core.selection) core.selectMany(core.selectedWidgets.map(w => w.id)) }) }}><SquareDashedMousePointer /><span>多选图层</span></button>}
        {!mobilePanel && !pickingCells && core.selectedWidgets.length > 0 && <button className="mobile-selection-properties" aria-label="编辑所选图层" onClick={() => openMobilePanel('properties')}><SlidersHorizontal /><span>{core.selectedWidgets.length} 个已选</span></button>}
        {mobilePanel && <div className="mobile-panel-switch" role="tablist" aria-label="编辑面板内容" onKeyDown={event => {
          if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          const next = event.key==='Home' ? 'controls' : event.key==='End' ? 'properties' : mobilePanel==='controls' ? 'properties' : 'controls'
          openMobilePanel(next)
          event.currentTarget.querySelector<HTMLButtonElement>(`#canvas-tab-${next}`)?.focus()
        }}>
          {(['controls','properties'] as const).map(panel => <button key={panel} id={`canvas-tab-${panel}`} role="tab"
            tabIndex={mobilePanel===panel ? 0 : -1} aria-selected={mobilePanel===panel} aria-controls={`canvas-mobile-${panel}`}
            onClick={() => openMobilePanel(panel)}>{panel==='controls' ? '控件与图层' : '属性'}</button>)}
        </div>}
        <button key="toggle" className="mobile-panel-toggle" aria-label={mobilePanel ? '关闭编辑面板' : '打开编辑面板'} aria-expanded={Boolean(mobilePanel)}
          aria-controls={`canvas-mobile-${mobilePanel ?? initialMobilePanel}`} onClick={() => mobilePanel ? setMobilePanel(null) : openMobilePanel()}>
          {mobilePanel ? <ChevronDown /> : <><ChevronUp /><span>控件与属性</span></>}
        </button>
      </nav>
      </div>
      <Inspector core={core} act={act} notice={setNotice} imageRequest={imageRequest} weather={weatherData} onWeather={updateWeather} mobileTabs={Boolean(mobilePanel)}
        onEdit={() => { setMobilePanel(null); beginInlineEdit() }} onEditFirstCell={editFirstGridCell} onClearCell={() => act(deleteSelection)}/>
    </ResizableEditorPanels>
    {notice && <FeedbackNotice noticeKey={noticeRevision}>{notice}</FeedbackNotice>}
    <footer><span>拖动空白区平移 · 滚轮缩放</span></footer>
    <UnsavedCanvasGuard dirty={dirty} save={async () => await save({target:'page',name:effectiveName,kind:pageKind}) && savedSnapshot.current === JSON.stringify(core.doc)}
      discard={async () => {await db.canvasDrafts.delete(draftKey);return true}} />
    {saveDialog && <SaveDocumentDialog name={effectiveName} kind={pageKind} pageMode={pageMode} save={save} close={() => { setSaveDialog(false); requestAnimationFrame(() => host.current?.closest('.leafer-lab')?.querySelector<HTMLButtonElement>('button[aria-label="保存作品"]')?.focus()) }} />}
    {effectDialog && <DeviceEffectDialog prepareCanvas={() => exportCanvas()}
      overlay={frame => overlayBrandPreview(frame, { connection, activation, brandVisible, screen,
        capabilities: { imageReadingOrientation: readingOrientation } }, core.doc.colorMode ?? 2)}
      color={core.doc.colorMode ?? 2} screen={connection === 'connected' ? screen : null} close={() => setEffectDialog(false)} />}
    {picker && <ControlPicker kind={picker} mode={core.doc.colorMode} close={()=>setPicker(null)}
      addShape={value=>{addShape(value);setPicker(null)}}
      addSticker={sticker=>{addSticker(sticker);setPicker(null)}}/>}
    {resizePrompt && <CanvasSizeDialog key={screenKey} current={core.doc} target={resizePrompt} fits={Boolean(centeredCanvasOffset(core.doc, resizePrompt))}
      close={resize => {
        setHandledScreen(screenKey)
        if (resize && core.resizeCanvas(resizePrompt)) { closeInline(); redraw() }
      }} />}
    {sendDialog && <SendCanvasDialog defaultName={effectiveName} prepareCanvas={() => exportCanvas()} readingCanvasSize={core.doc}
      contentType={['schedule', 'todo', 'business', 'wifi'].includes(pageKind) ? pageKind as ImageSlotContentType : 'page'}
      notice={clippedText ? '有文字超出文本框，设备只会显示预览中可见的内容。' : undefined}
      canSend={() => outputReady && canSendDocument(core.doc)} message={setNotice} close={() => setSendDialog(false)} />}
    {nfc.operation && <NfcOperationDialog operation={nfc.operation} close={nfc.close} />}
  </main>
}
