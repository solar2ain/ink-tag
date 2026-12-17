import { stickerTiles } from '../../../../packages/inktag-editor-core/src/stickers'
import { decorationPath, textDecorationFrame } from '../../../../packages/inktag-editor-core/src/shape'
import type * as Leafer from 'leafer-editor'
import { cellFrame, drawPlan, gridWidget, kindOf, locked, deviceMark, resizable, resizeCorners, strokePixelRuns, documentPageMode, type EditorCore, type Widget, type Document, type PageMode, type Point, type Selection } from '../../../../packages/inktag-editor-core/src/index'
import { inkColor, inksFor } from './palette'
import { previewPaper } from './deviceEffect'
import { layoutRuledNote } from './ruledNote'
import { joinTextLines } from './textLines'
import { createQrMatrix } from '../../qr/qr'
import { scaledQrRuns } from '../../qr/scaledQr'
import { demoWeather, weatherPrimitives, type WeatherData, type WeatherLunarFormatter } from '../../../../packages/inktag-editor-core/src/weather'
import { creationFontAssets, creationPixelFont, loadCreationFont } from '../../data/creationFonts'
import { ensureBundledFont } from '../../data/bundledFonts'
import { imagePromptX, imageShapePath } from './imageShape'
import { emojiPixelCss, type RichTextFrame } from './richTextRenderer'

type ScenePixels = Omit<RichTextFrame, 'alpha'> & { alpha?: Uint8Array }

/** The same scene + gesture adapter runs with leafer-editor or @leafer-editor/miniapp. */
export function mountScene(engine: Pick<typeof Leafer, 'Group' | 'Box' | 'Path' | 'Rect' | 'Text' | 'PointerEvent'>,
  canvas: Leafer.Leafer, core: EditorCore, notify: (interacting: boolean) => void, zoom = 1,
  raster?: (widget: Widget, doc: Document) => { width: number; height: number; pixels: Uint8Array } | undefined,
  resolveText: (widget: Widget, text: string) => string = (_widget,text) => text,
  richRaster?: (widget: Widget, content: NonNullable<Widget['cells'][0][0]['richText']>, style: Widget['style'], width: number,height: number,mode?:PageMode,firstBaseline?:number,emojiPalette?:number) => ScenePixels,
  brand?: (width:number,height:number) => {x:number;y:number;width:number;height:number;pixels:Uint8Array} | undefined,
  manualInput = false, images?: {image:(w:Widget,doc:Document,preview:boolean)=>string|undefined;ready:(doc:Document)=>Promise<void>;dispose:()=>void},
  weather: () => WeatherData = demoWeather, formatLunar?: WeatherLunarFormatter, editSelection?: () => void) {
  const { Group, Box, Path, Rect, Text, PointerEvent } = engine
  const root = new Group({ scaleX: zoom, scaleY: zoom })
  canvas.add(root)
  const render = (preview = true, includeDeviceMark = preview) => {
    root.clear()
    const { width, height } = core.doc
    const pageMode = documentPageMode(core.doc)
    // Same perceived white as the image editor. Presentation only: export
    // calls render(false), preserving native white pixels for dithering/send.
    const paper=previewPaper
    const emojiPalette = preview ? undefined : core.doc.colorMode ?? 2
    const ink = (color: string) => {const value=inkColor(color, core.doc.colorMode);return preview&&value.toLowerCase()==='#ffffff'?paper:value}
    const checkboxInk = inksFor(core.doc.colorMode).find(color => color.name === '红')?.color ?? '#000000'
    const pixelColors = ['#ffffff','#000000','#dc3026','#ebc219','#2c61a5','#137463','#e18b23']
    const pixels = (frame: ScenePixels, group: Leafer.Group) => {
      for(let y=0;y<frame.height;y++) for(let x=0;x<frame.width;) {
        const index=y*frame.width+x, color=frame.pixels[index], emoji=frame.emojiColors?.[index]
        const visible=frame.alpha?frame.alpha[index]:Boolean(color),start=x++
        while(x<frame.width&&frame.pixels[y*frame.width+x]===color&&frame.emojiColors?.[y*frame.width+x]===emoji&&(!frame.alpha||frame.alpha[y*frame.width+x]===visible))x++
        if(visible)group.add(new Rect({x:start,y,width:x-start,height:1,fill:emoji?emojiPixelCss(emoji):ink(pixelColors[color]||'#000000')}))
      }
    }
    root.add(new Rect({ width, height, fill: preview?paper:'#ffffff' }))
    const native = core.doc.widgets.filter(w => w.native).sort((a,b) => Number(deviceMark(a)) - Number(deviceMark(b)))
    const layers = new Map<string, Leafer.Group>()
    const notes = new Map(core.doc.widgets.filter(widget => widget.noteRows !== undefined).map(widget => [widget.id, widget]))
    for (const item of drawPlan(core.doc)) {
      const widget = core.doc.widgets.find(w => w.id === item.widgetId)!
      if (widget.hostWeather) continue
      if (item.kind === 'native' || item.kind === 'stroke') continue
      if (!layers.has(item.widgetId)) layers.set(item.widgetId,new Group())
      const layer = layers.get(item.widgetId)!
      if (item.kind === 'sticker' && widget.stickerId) {
        for (const {x,y,width,height,color} of stickerTiles(widget.stickerId,item.width,item.height,core.doc.colorMode))
          layer.add(new Rect({x:item.x+x,y:item.y+y,width,height,fill:ink(color)}))
        continue
      }
      if (item.kind === 'line') { layer.add(new Rect({ x: item.x, y: item.y, width: item.width, height: item.height, fill: ink(item.color) })); continue }
      const shape = widget.imageShape && widget.imageShape !== 'rect' ? widget.imageShape : undefined
      const decoration = widget.decoration
      const box = new Box({ x: item.x, y: item.y, width: item.width, height: item.height,
        overflow: 'hide', fill: shape || decoration ? undefined : ink(item.background) })
      if (decoration) {
        // A single outline keeps the interior opaque even at fractional editor zoom.
        const strokeWidth = Math.min(decoration.borderWidth ?? 0,Math.min(item.width,item.height)/2)
        box.add(new Path({
          path:decorationPath(decoration,item.width,item.height),
          fill:ink(item.background),
          stroke:strokeWidth ? ink(item.borderColor ?? '#000000') : undefined,
          strokeWidth, strokeAlign:'inside', strokeJoin:'round',
        }))
      }
      if (item.kind === 'shape') { layer.add(box); continue }
      const textFrame = textDecorationFrame(decoration,item.width,item.height)
      const textBox = decoration ? new Box({...textFrame,overflow:'hide'}) : box
      if (decoration) box.add(textBox)
      if (!textFrame.width || !textFrame.height) { layer.add(box); continue }
      const note = notes.get(item.widgetId)
      if (note) {
        const { rows, textRows, richLines, top, pitch, firstBaseline, width, inset, style } = layoutRuledNote(decoration ? {...note,width:textFrame.width,height:textFrame.height} : note)
        for (let row = 0; row < rows; row++) {
          const y = top + row * pitch
          textBox.add(new Rect({ x: 0, y: y + pitch - 1, width: textFrame.width, height: 1, fill: ink(note.noteLineColor ?? style.borderColor ?? '#191919') }))
        }
        if (rows && textRows && richRaster) {
          const text = new Group({ x: inset, y: top })
          const runs = joinTextLines(richLines.slice(0, rows))
          pixels(richRaster(note, { runs, lineHeight: pitch, verticalAlign: 'top' }, style, width, textFrame.height - top, pageMode, firstBaseline, emojiPalette), text)
          textBox.add(text)
        }
        layer.add(box); continue
      }
      if (item.border) {
        const edge = ink(item.borderColor || '#191919')
        box.add(new Rect({ x: 0, y: 0, width: item.width, height: 1, fill: edge }))
        box.add(new Rect({ x: 0, y: 0, width: 1, height: item.height, fill: edge }))
        if (item.lastCol) box.add(new Rect({ x: item.width - 1, y: 0, width: 1, height: item.height, fill: edge }))
        if (item.lastRow) box.add(new Rect({ x: 0, y: item.height - 1, width: item.width, height: 1, fill: edge }))
      }
      if (item.kind === 'qr') {
        try {
          if (!item.text) throw new RangeError('请输入二维码内容')
          const matrix = createQrMatrix(item.text)
          const qr=scaledQrRuns(matrix,item.width,item.height)
          box.add(new Rect({x:qr.left,y:qr.top,width:qr.size,height:qr.size,fill:ink('#ffffff')}))
          for(const run of qr.runs)box.add(new Rect({...run,fill:'#000000'}))
        } catch(error) { box.add(new Text({ text: error instanceof RangeError?error.message:'二维码内容过长', fontSize: 9, fill: '#b32025' })) }
        layer.add(box); continue
      }
      if (item.kind === 'image') {
        const image = images ? images.image(widget, core.doc, preview) : item.image
        if (shape) box.add(new Path({ path: imageShapePath(shape, item.width, item.height), stroke: image ? undefined : '#191919', strokeWidth: 1, fill: ink(item.background) }))
        if (!shape || image) box.add(new Rect({ width: item.width, height: item.height, stroke: image ? undefined : '#191919', strokeWidth: 1,
          fill: image ? { type: 'image', url: image, mode: item.imageFit === 'cover' ? 'cover' : 'fit' } : undefined }))
        const promptX = imagePromptX(shape), promptWidth = Math.min(item.width, 2 * item.width * Math.min(promptX, 1 - promptX))
        if (!image) box.add(new Text({ x: item.width * promptX - promptWidth / 2, width: promptWidth, height: item.height,
          text: item.imageSlots ? `图槽轮播\n${item.imageSlots.slotIds.length ? item.imageSlots.slotIds.slice(0,5).map(id=>id+1).join(' → ')+(item.imageSlots.slotIds.length>5?' …':'') : '请选择图槽'}\n${item.imageSlots.intervalSeconds} 秒 · 预览占位` : '＋ 添加图片',
          fontSize: Math.max(6, Math.min(12, Math.floor(Math.min(item.width / 7, item.height / 3)))),
          fill: '#c42d30', textAlign: 'center', verticalAlign: 'middle' }))
        layer.add(box); continue
      }
      const inset = item.kind === 'todo' || item.kind === 'list' ? item.fontSize + 12 : 4
      if (item.kind === 'todo') {
        // Keep checkbox edges on the export pixel grid so blended reds cannot quantize to yellow.
        const size = Math.min(Math.floor(item.fontSize), Math.max(4, Math.floor(item.height - 4)))
        const x = Math.round(item.x + 4) - item.x
        const y = Math.round(item.y + (item.height - size) / 2) - item.y
        const paper = ink('#ffffff')
        box.add(new Rect({ x, y, width: size, height: size, fill: checkboxInk }))
        if (item.checked) {
          const points = [[.19,.51], [.42,.74], [.81,.27]].map(([px,py]) => ({
            x: Math.round((size - 1) * px), y: Math.round((size - 1) * py),
          }))
          const runs = strokePixelRuns({ width: size, height: size, stroke: { width: Math.max(1, Math.round(size * .12)), points } })
          for (const run of runs) box.add(new Rect({ x: x + run.x, y: y + run.y, width: run.width, height: 1, fill: paper }))
        } else {
          box.add(new Rect({ x: x + 1, y: y + 1, width: size - 2, height: size - 2, fill: paper }))
        }
      } else if (item.kind === 'list') box.add(new Text({ x: 4, width: item.fontSize, height: item.height,
        text: '•', fontSize: item.fontSize, fill: ink(item.color), verticalAlign: 'middle' }))
      const simplePixelText = !item.richText && pageMode === 'static' && creationPixelFont(item.fontFamily)
      const content = item.richText ?? (simplePixelText ? { runs: [{ text: item.text }] } : undefined)
      if(content && richRaster) {
        const offset = item.kind==='text' && !simplePixelText ? 0 : inset
        const group=new Group({x:offset})
        const frame = richRaster(widget,content,item,Math.max(1,textFrame.width-offset-(simplePixelText?4:0)),textFrame.height,pageMode,undefined,emojiPalette)
        pixels(frame,group)
        if (item.kind === 'todo' && item.checked) {
          let left=frame.width,right=-1,top=frame.height,bottom=-1
          frame.pixels.forEach((p,i)=>{if(frame.alpha ? frame.alpha[i] : p){const x=i%frame.width,y=Math.floor(i/frame.width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}})
          if(right>=left)group.add(new Rect({x:left,y:Math.round((top+bottom)/2),width:right-left+1,height:Math.max(1,Math.round(item.fontSize/14)),fill:ink(item.color)}))
        }
        textBox.add(group)
      } else textBox.add(new Text({ x: inset, width: Math.max(0, textFrame.width - inset - 4), height: textFrame.height,
        text: resolveText(core.doc.widgets.find(w => w.id === item.widgetId)!,item.text), fontFamily: item.fontFamily || 'sans-serif', fontSize: item.fontSize,
        fontWeight: item.bold ? 'bold' : 'normal', fill: ink(item.color),
        textDecoration: item.kind === 'todo' && item.checked ? 'delete' : 'none',
        textAlign: item.align || 'center', verticalAlign: 'middle', textWrap: item.kind === 'text' ? 'normal' : 'none', textOverflow: 'hide',
        opacity: 1 }))
      layer.add(box)
    }
    for (const widget of core.doc.widgets) if (widget.hostWeather) {
      const layer=new Box({x:widget.x,y:widget.y,width:widget.width,height:widget.height,overflow:'hide',fill:ink(widget.style.background??'transparent')})
      for(const p of weatherPrimitives(widget,weather(),formatLunar)) {
        if(p.kind==='text') layer.add(new Text({x:p.x,y:p.y,width:p.width,height:p.height,text:p.text,fontSize:p.size,fontFamily:widget.style.fontFamily||'sans-serif',fontWeight:p.bold?'bold':'normal',fill:ink(p.color),textAlign:p.align||'left',verticalAlign:'middle',textOverflow:'hide'}))
        else if(p.kind==='rect') layer.add(new Rect({x:p.x,y:p.y,width:p.width,height:p.height,fill:ink(p.color)}))
        else layer.add(new Rect({x:p.x,y:p.y,width:Math.hypot(p.x2-p.x,p.y2-p.y),height:p.thickness,rotation:Math.atan2(p.y2-p.y,p.x2-p.x)*180/Math.PI,fill:ink(p.color)}))
      }
      layers.set(widget.id,layer)
    }
    for (const widget of core.doc.widgets) if (kindOf(widget) === 'stroke') {
      const layer = new Group({ x: widget.x, y: widget.y })
      // Fill one path so touching pixel runs have no antialiased seams at fractional zoom.
      const path = strokePixelRuns(widget).map(({x,y,width}) => `M ${x} ${y} h ${width} v 1 h -${width} Z`).join(' ')
      layer.add(new Path({ path, fill: ink(widget.style.color) }))
      layers.set(widget.id, layer)
    }
    for (const w of native) {
      if (deviceMark(w) && (!includeDeviceMark || brand)) continue
      const frame = raster?.(w, core.doc)
      if (!frame) continue
      const group = new Group({ x: w.x, y: w.y })
      pixels(frame,group)
      layers.set(w.id,group)
    }
    for (const w of [...core.doc.widgets].sort((a,b) => Number(deviceMark(a)) - Number(deviceMark(b)))) { const layer=layers.get(w.id); if (layer) root.add(layer) }
    // Device mark is an immutable preview overlay, never stored in the editable document.
    if (includeDeviceMark && brand) { const frame=brand(width,height); if(frame){const group=new Group({x:frame.x,y:frame.y}); pixels(frame,group); root.add(group)} }
    else if (includeDeviceMark && !native.some(deviceMark)) root.add(new Text({ x: width - 90, y: height - 16, width: 86, height: 14, text: 'InkTag base',
      fontSize: 10, fontWeight: 'bold', textAlign: 'right', verticalAlign: 'middle', fill: '#191919' }))
    const w = core.selected, s = core.selection
    if(preview)root.add(new Rect({width,height,stroke:'#191919',strokeWidth:2,fill:undefined,hittable:false}))
    if (preview && w) {
      const border = (frame: { x: number; y: number; width: number; height: number }) => {
        const edge = Math.max(1 / zoom, 1)
        root.add(new Rect({ x: frame.x, y: frame.y, width: frame.width, height: edge, fill: '#2874e0' }))
        root.add(new Rect({ x: frame.x, y: frame.y + frame.height - edge, width: frame.width, height: edge, fill: '#2874e0' }))
        root.add(new Rect({ x: frame.x, y: frame.y, width: edge, height: frame.height, fill: '#2874e0' }))
        root.add(new Rect({ x: frame.x + frame.width - edge, y: frame.y, width: edge, height: frame.height, fill: '#2874e0' }))
      }
      border(core.multiple ? core.selectionBounds! : w)
      if (!core.multiple && !locked(w)) {
        const selectedCells=s?.cells ?? (s?.row!==undefined && s.col!==undefined ? [{row:s.row,col:s.col}] : [])
        for (const {row,col} of selectedCells) if (w.cells[row]?.[col]) {
          const cell = cellFrame(w,row,col)
          root.add(new Rect({ ...cell, fill: '#2874e022' }))
          border(cell)
        }
      }
      if (!s?.cells && !core.multiple && resizable(w)) for (const h of resizeCorners(w)) root.add(new Rect({ x: h.x - 4 / zoom, y: h.y - 4 / zoom,
        width: 8 / zoom, height: 8 / zoom, fill: '#ffffff', stroke: '#2874e0', strokeWidth: 1 / zoom, cursor: h.corner==='nw'||h.corner==='se'?'nwse-resize':'nesw-resize' }))
    }
    if (preview) {
      const guideLine = (axis: 'x' | 'y', position: number, color: string, dashed: boolean) => {
        const end = axis === 'x' ? height : width, step = dashed ? 8 / zoom : end
        for (let start = 0; start < end; start += step) root.add(new Rect({ x: axis === 'x' ? position : start, y: axis === 'y' ? position : start,
          width: axis === 'x' ? 1 / zoom : Math.min(dashed ? 4 / zoom : end, end - start),
          height: axis === 'y' ? 1 / zoom : Math.min(dashed ? 4 / zoom : end, end - start), fill: color, hittable: false }))
      }
      if (core.showGuides) for (const guide of core.doc.guides ?? []) guideLine(guide.axis, guide.position, '#139cba', true)
      for (const line of core.snapLines) guideLine(line.axis, line.position, '#d743a1', false)
      if (core.marquee) root.add(new Rect({ ...core.marquee, fill: '#2874e01a', stroke: '#2874e0', strokeWidth: 1 / zoom, hittable: false }))
    }
  }
  const changed = (interacting = false) => { render(); notify(interacting) }
  let press: { point: Point; first: boolean; moved: boolean; grid?: Widget; held?: boolean } | undefined
  let lastTap: { point: Point; selection: Selection; at: number } | undefined
  const gridAt = (point: Point) => {
    const hit = core.widgetAt(point)
    if (hit && !hit.groupId && gridWidget(hit) && !locked(hit)) return hit
  }
  const pickCell = (point: Point, grid: Widget, start = false) => {
    if (start || core.selection?.id !== grid.id) core.select(grid.id)
    if (!core.selection?.cells) core.startGridSelection()
    core.toggleGridCellAt(point)
    if (!core.gridCells.length) core.endGridSelection()
  }
  const down = (e: Leafer.PointerEvent) => {
    const point = e.getInnerPoint(root), before = core.selection?.id
    const touch = e.pointerType === 'touch'
    const grid = editSelection && !core.multiSelect && (touch ? core.selection?.cells : e.shiftKey && !e.ctrlKey && !e.metaKey)
      ? gridAt(point) : undefined
    if (grid && (!touch || grid.id === before)) {
      press = { point, first: false, moved: false, grid }
      changed(true)
      return
    }
    core.endGridSelection()
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    core.down(point, 6 / zoom, additive)
    press = editSelection && !additive && !core.multiSelect && !core.multiple
      ? { point, first: before !== core.selection?.id, moved: false } : undefined
    changed(true)
  }
  const longPress = (e: Leafer.PointerEvent) => {
    if (e.pointerType !== 'touch' || !press || press.moved || press.grid) return
    const grid = gridAt(press.point)
    if (!grid) return
    core.cancel()
    pickCell(press.point, grid, true)
    press.grid = grid
    press.held = true
    lastTap = undefined
    changed()
  }
  const move = (e: Leafer.PointerEvent) => {
    const point = e.getInnerPoint(root)
    if (press && Math.hypot(point.x - press.point.x, point.y - press.point.y) * zoom > 5) press.moved = true
    if (press?.grid) return
    if (core.move(point, 3 / zoom, 5 / zoom, e.altKey)) changed(true)
  }
  const up = (e: Leafer.PointerEvent) => {
    const point = e.getInnerPoint(root), cancelled = 'isCancel' in e && e.isCancel
    if (press?.grid) {
      if (!cancelled && !press.held && !press.moved && Math.hypot(point.x - press.point.x, point.y - press.point.y) * zoom <= 5)
        pickCell(point, press.grid)
      press=undefined
      lastTap=undefined
      changed()
      return
    }
    const gridEdge = 4 / zoom
    if (cancelled) core.cancel(); else core.up(point, gridEdge)
    const tap = !cancelled && press && !press.moved && Math.hypot(point.x - press.point.x, point.y - press.point.y) * zoom <= 5
    if (tap && press?.first) core.selectCellAt(point, gridEdge)
    if (press && core.selection?.row === undefined && core.selected && kindOf(core.selected) === 'text' && !locked(core.selected))
      core.selection = { id: core.selected.id, row: 0, col: 0 }
    const selected = core.selection, widget = core.selected
    if (tap && selected && widget && !locked(widget)) {
      const now = performance.now()
      const imagePrompt = kindOf(widget) === 'image' && !widget.image && !widget.imageSlots &&
        Math.abs(point.x - widget.x - widget.width * imagePromptX(widget.imageShape)) <= Math.min(44, widget.width / 2) &&
        Math.abs(point.y - widget.y - widget.height / 2) <= Math.min(14, widget.height / 2)
      const doubleTap = lastTap && now - lastTap.at <= 400 && Math.hypot(point.x - lastTap.point.x, point.y - lastTap.point.y) * zoom <= 16 &&
        selected.id === lastTap.selection.id && selected.row === lastTap.selection.row && selected.col === lastTap.selection.col
      if (imagePrompt || doubleTap) {
        lastTap = undefined
        editSelection?.()
      } else lastTap = { point, selection: { ...selected }, at: now }
    } else lastTap = undefined
    press = undefined
    changed()
  }
  if (!manualInput) {
    canvas.on(PointerEvent.DOWN, down)
    canvas.on(PointerEvent.MOVE, move)
    canvas.on(PointerEvent.UP, up)
    if (editSelection) canvas.on(PointerEvent.LONG_PRESS, longPress)
  }
  render()
  return { render, interruptPointer: () => {
    lastTap = undefined
    canvas.interaction?.pointerCancel()
  }, exportPng: async (includeDeviceMark = false) => {
    const documentBefore = JSON.stringify(core.doc)
    const fonts = documentPageMode(core.doc) === 'static' ? creationFontAssets(core.doc).map(loadCreationFont) : []
    await Promise.all([...fonts, ensureBundledFont(documentBefore), images?.ready(core.doc)])
    if (documentBefore !== JSON.stringify(core.doc)) throw new Error('准备导出期间画板已修改，请待预览完成后重试。')
    const view = { x: root.x, y: root.y, scaleX: root.scaleX, scaleY: root.scaleY }
    root.set({ x: 0, y: 0, scaleX: 1, scaleY: 1 }); render(false, includeDeviceMark)
    try {
      const { width, height } = core.doc
      const result = await root.export('png', { blob: true, clip: { x: 0, y: 0, width, height }, pixelRatio: 1, smooth: false })
      if (!(result.data instanceof Blob) || result.error) throw new Error('画板导出失败')
      return result.data
    } finally { root.set(view); render() }
  }, viewport: (view: { x: number; y: number; zoom: number }) => {
    const scaleChanged = zoom !== view.zoom
    zoom = view.zoom
    root.set({ x: view.x, y: view.y, scaleX: zoom, scaleY: zoom })
    if (scaleChanged) render()
  }, destroy: () => {
    images?.dispose(); core.cancel(); canvas.off(PointerEvent.DOWN, down); canvas.off(PointerEvent.MOVE, move); canvas.off(PointerEvent.UP, up); canvas.off(PointerEvent.LONG_PRESS, longPress); root.destroy()
  } }
}
