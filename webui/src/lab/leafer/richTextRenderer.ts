import { emojiFallbackRuns, emojiFontFamily, joinTextLines, textLines } from './textLines'
import { layoutRichText, textLineHeight, type TextMetrics } from '../../../../packages/inktag-editor-core/src/richText'
import type { RichText, Style, TextRun, Widget, PageMode } from '../../../../packages/inktag-editor-core/src/index'
import { DevicePixelGfx, type DevicePixelFrame } from '../../device-gui/devicePixelGfx'
import { missingDeviceGlyphs } from '../../device-gui/fontRenderer'
import { resolveTextTemplate } from '../../device-gui/textVariables'
import { defaultDeviceGuiStyle, type DeviceGuiWidget } from '../../device-gui/model'
import { previewDefaultTimestamp } from '../../design/layoutPreviewTime'
import { creationPixelFont, rasterCreationText } from '../../data/creationFonts'
import { ditherFrame } from '../../image/processing'

export function textWidget(w: Widget): DeviceGuiWidget {
  return { id: w.id, kind: 'raster-text', variant: 'normal', frame: w, style: defaultDeviceGuiStyle,
    data: { text: w.cells[0][0].text, sample: { timestamp: previewDefaultTimestamp.v1, ...w.sample }, countdownTarget: w.countdownTarget } }
}
export function resolveLabText(w: Widget, text: string) { return text.includes('{{') ? resolveTextTemplate(text,textWidget(w)) : text }
type Glyphs = TextMetrics & { width: number; height: number; mask: Uint8Array; rgba?: Uint8ClampedArray }
export type RichTextFrame = DevicePixelFrame & { alpha: Uint8Array; emojiColors?: Uint32Array }
export const emojiPixelCss = (pixel: number) => `#${(pixel & 0xffffff).toString(16).padStart(6, '0')}`
export const nativeFontSize = (id: string) => id==='wqy9-lunar'?12:id==='wqy12-lunar'?16:id.includes('18')?24:20
const cache = new Map<string, Glyphs>()
export function clearTextRasterCache() { cache.clear() }
let hostCanvas: (() => HTMLCanvasElement) | undefined
export function setTextRasterCanvasFactory(factory: () => HTMLCanvasElement) { hostCanvas=factory;cache.clear() }
export function measureTextRun(run: TextRun, style: Style, useCreationFonts = false): Glyphs {
  const fontId = run.fontId || (run.style?.fontFamily ? undefined : style.fontId)
  const scale = run.scale ?? (fontId?Math.round(style.fontSize/nativeFontSize(fontId)*256):256)
  const pixelFamily = useCreationFonts && !fontId && creationPixelFont(style.fontFamily)
  const colorEmoji = useCreationFonts && style.fontFamily === emojiFontFamily
  const key = JSON.stringify([run.text,fontId,scale,run.raster,style.fontFamily,style.fontSize,style.bold,Boolean(pixelFamily),colorEmoji])
  const cached = cache.get(key); if (cached) return cached
  const pixelRaster = pixelFamily && rasterCreationText(run.text, style)
  if (pixelRaster) {
    if(cache.size>=512) cache.delete(cache.keys().next().value!)
    cache.set(key,pixelRaster)
    return pixelRaster
  }
  const pad = 32, baseline = 256
  let advance: number, frame: DevicePixelFrame
  let sourceColors: Uint8ClampedArray | undefined
  if (fontId || (!hostCanvas && typeof document === 'undefined')) {
    const gfx = new DevicePixelGfx(1,1)
    gfx.setFont(fontId || 'wqy9-lunar'); gfx.setFontScale(scale)
    advance = Math.min(8192,gfx.getUTF8Width(run.text))
    const target = new DevicePixelGfx(Math.max(1,advance + pad * 2),512)
    target.setFont(fontId || 'wqy9-lunar'); target.setFontScale(scale)
    target.fontRasterMode = run.raster ?? 'nearest'; target.setFontMode(1)
    target.setCursor(pad,baseline); target.print(run.text)
    if (style.bold) { target.setCursor(pad+1,baseline); target.print(run.text) }
    frame = target.frame
  } else {
    const canvas = hostCanvas ? hostCanvas() : document.createElement('canvas'), ctx = canvas.getContext('2d')!
    const font = `${style.bold ? 'bold' : 'normal'} ${style.fontSize}px ${!pixelFamily && style.fontFamily || 'sans-serif'}`
    ctx.font = font; advance = Math.min(8192,Math.ceil(ctx.measureText(run.text).width))
    canvas.width = advance + pad * 2; canvas.height = 512
    ctx.font = font; ctx.textBaseline = 'alphabetic'; ctx.fillText(run.text,pad,baseline)
    const rgba = ctx.getImageData(0,0,canvas.width,canvas.height).data
    const emoji = style.fontFamily === emojiFontFamily
    if (colorEmoji) sourceColors = rgba
    const stride = canvas.width * 4
    const pixels = Uint8Array.from({ length: canvas.width * canvas.height }, (_, i) => {
      const alpha = i * 4 + 3
      if ((rgba[alpha] ?? 0) < 128) return 0
      if (!emoji || colorEmoji) return 1
      // Preserve the silhouette and dark details when converting a color emoji to ink.
      const dark = rgba[alpha - 3] * .2126 + rgba[alpha - 2] * .7152 + rgba[alpha - 1] * .0722 < 145
      const edge = rgba[alpha - 4] < 128 || rgba[alpha + 4] < 128 ||
        rgba[alpha - stride] < 128 || rgba[alpha + stride] < 128
      return dark || edge ? 1 : 0
    })
    frame = { width:canvas.width,height:canvas.height,pixels }
  }
  let x1=frame.width,y1=frame.height,x2=-1,y2=-1
  frame.pixels.forEach((p,i) => { if(p) { const x=i%frame.width,y=Math.floor(i/frame.width); x1=Math.min(x1,x); y1=Math.min(y1,y); x2=Math.max(x2,x); y2=Math.max(y2,y) } })
  if (x2 < 0) { x1=pad; x2=pad-1; y1=baseline; y2=baseline-1 }
  const width=x2-x1+1,height=y2-y1+1,mask=new Uint8Array(width*height)
  const rgba = sourceColors ? new Uint8ClampedArray(width * height * 4) : undefined
  for(let y=0;y<height;y++) {
    const start = (y+y1)*frame.width+x1
    mask.set(frame.pixels.subarray(start,start+width),y*width)
    if (rgba && sourceColors) rgba.set(sourceColors.subarray(start*4,(start+width)*4),y*width*4)
  }
  const result = { advance,left:x1-pad,top:y1-baseline,right:x2-pad+1,bottom:y2-baseline+1,width,height,mask,rgba }
  if (!pixelFamily) {
    if(cache.size>=512) cache.delete(cache.keys().next().value!)
    cache.set(key,result)
  }
  return result
}
export function richTextLayout(w: Widget, content = w.cells[0][0].richText!, style = w.style, width=w.width, height=w.height, mode:PageMode='dynamic') {
  const resolved = content.runs
    .map(run => ({ ...run, text: resolveLabText(w, run.text) }))
    .flatMap(run => mode === 'static' ? emojiFallbackRuns(run) : [run])
    .map(run => {
      const font = run.fontId || (run.style?.fontFamily ? undefined : style.fontId)
      // Host-raster pages may use browser fallback for characters missing from the device font.
      return mode !== 'dynamic' && font && missingDeviceGlyphs(font, run.text).length
        ? { ...run, fontId: undefined, scale: undefined, style: { ...run.style, fontId: undefined, fontFamily: run.style?.fontFamily || style.fontFamily || 'sans-serif' } }
        : run
    })
  const measure = (run: TextRun, local: Style) => measureTextRun(run, local, mode === 'static')
  let runs: TextRun[] = resolved
  if (content.wrap) {
    const lines = textLines(resolved, Math.max(1, width - 2 * (content.padding ?? 0)), run => {
      const glyph = measure(run, { ...style, ...run.style })
      return Math.max(glyph.right, glyph.advance) - Math.min(0, glyph.left)
    }, true)
    runs = joinTextLines(lines)
  }
  const lineHeight = content.lineHeight ?? (content.lineGap === undefined ? textLineHeight({ ...content, runs: resolved }, style) : undefined)
  return layoutRichText({ ...content, runs, lineHeight }, style, width, height, measure)
}
const colors = ['#ffffff','#000000','#dc3026','#ebc219','#2c61a5','#137463','#e18b23']
function colorIndex(hex: string) {
  const channels=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16))
  const input=channels(hex), distances=colors.map(c=>channels(c).reduce((sum,v,i)=>sum+(v-input[i])**2,0))
  return distances.indexOf(Math.min(...distances))
}
export function richTextRaster(w: Widget, content: RichText, style=w.style, width=w.width,height=w.height,mode:PageMode='dynamic', firstBaseline?: number, emojiPalette?: number): RichTextFrame {
  const length=Math.max(1,Math.round(width))*Math.max(1,Math.round(height))
  const frame: RichTextFrame = { width:Math.max(1,Math.round(width)),height:Math.max(1,Math.round(height)),pixels:new Uint8Array(length),alpha:new Uint8Array(length) }
  const layout = richTextLayout(w,content,style,width,height,mode)
  const dy = firstBaseline === undefined ? 0 : firstBaseline - layout.baselines[0]
  for (const line of layout.underlines) {
    const y = line.y + dy
    if (y < 0 || y >= frame.height) continue
    const start = y * frame.width + Math.max(0, line.x)
    const end = y * frame.width + Math.min(frame.width, line.x + line.width)
    frame.pixels.fill(colorIndex(line.color), start, end)
    frame.alpha.fill(1, start, end)
  }
  for (const r of layout.runs) {
    const glyph=measureTextRun(r.run,r.style,mode==='static'), color=colorIndex(r.style.color)
    const { rgba, width, height } = glyph
    const emoji = rgba && emojiPalette !== undefined && width && height
      ? ditherFrame({ width, height, data: rgba }, { color: emojiPalette, algorithm: 'bayer', strength: .75, contrast: 1, heavyInk: false }).data : rgba
    if (emoji) frame.emojiColors ??= new Uint32Array(length)
    for(let y=0;y<glyph.height;y++) for(let x=0;x<glyph.width;x++) {
      const px=r.x+glyph.left+x,py=r.y+glyph.top+y+dy
      const source = y*width+x
      if (px<0 || py<0 || px>=frame.width || py>=frame.height || !glyph.mask[source]) continue
      const target = py*frame.width+px
      frame.pixels[target]=color; frame.alpha[target]=1
      // Reserve zero for ordinary text so that a black emoji pixel is still a color pixel.
      if (frame.emojiColors) frame.emojiColors[target]=emoji ? 0x1000000 | emoji[source*4]<<16 | emoji[source*4+1]<<8 | emoji[source*4+2] : 0
    }
  }
  return frame
}
export function richTextWarnings(w: Widget, content: RichText, mode:PageMode='dynamic') {
  if(mode!=='dynamic')return []
  const missing=new Set<string>()
  for(const r of content.runs) {const font=r.fontId||(r.style?.fontFamily?undefined:w.style.fontId);if(font) missingDeviceGlyphs(font,resolveLabText(w,r.text)).forEach(c=>missing.add(c))}
  return [...missing]
}
