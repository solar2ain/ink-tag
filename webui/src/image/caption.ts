import { inkPreviewWhite } from '../../../packages/inktag-client-core/src/paper-preview'
import { decorationRuns, textDecorationFrame, type Decoration } from '../../../packages/inktag-editor-core/src/shape'
import type { Document, Widget } from '../../../packages/inktag-editor-core/src/index'
import { emojiPixelCss, richTextLayout, richTextRaster } from '../lab/leafer/richTextRenderer'
import { deviceGuiFontOptions } from '../device-gui/model'
import { maxCreationFontSize } from '../data/creationFonts'
import { inkColor } from '../lab/leafer/palette'

export type Caption = {
  text: string; size: number; color: string; x: number; y: number
  font?: string; bold?: boolean; background?: string; align?: 'left' | 'center' | 'right'
  width?: number; height?: number; decoration?: Decoration; borderColor?: string
}

export function captionWidget(c: Caption, width: number, height: number, mode: Document['colorMode']): Widget {
  const fontId = deviceGuiFontOptions.find(font => font.id === c.font)?.id
  const widget: Widget = {
    id: 'caption', kind: 'text', name: '文字', decoration:c.decoration, width, height, x:0, y:0,
    style: {
      fontId, fontFamily:fontId ? undefined : c.font || 'sans-serif',
      fontSize:Math.max(6, Math.min(maxCreationFontSize, c.size)), bold:!!c.bold, align:c.align ?? 'center',
      color:inkColor(c.color, mode), background:inkColor(c.background ?? 'transparent', mode), borderColor:inkColor(c.borderColor ?? '#000000', mode),
    },
    cells: [[{text:c.text, richText:{runs:[{text:c.text}], wrap:true, padding:2, verticalAlign:'middle'}}]],
  }
  widget.width = Math.min(width, Math.max(24, Math.round(width * (c.width ?? 0.65))))
  const inset = textDecorationFrame(c.decoration,widget.width,height)
  // Fit the default height to the amount of usable room inside the outline.
  const textHeight = c.height ? 0 : richTextLayout(widget,undefined,widget.style,Math.max(1,inset.width),height,'static').height+8
  const boxHeight = c.height ? Math.round(height*c.height) : Math.ceil(c.decoration?.shape==='ellipse'
    ? (textHeight+2*((c.decoration.borderWidth ?? 0)+2))/.706
    : textHeight+2*textDecorationFrame(c.decoration,widget.width,textHeight).y)
  widget.height = Math.min(height, Math.max(24,boxHeight))
  widget.x = Math.round(Math.max(0, Math.min(width-widget.width, c.x*width-widget.width/2)))
  widget.y = Math.round(Math.max(0, Math.min(height-widget.height, c.y*height-widget.height/2)))
  return widget
}

export function resizeCaption(c: Caption, box: Widget, frame: {width:number;height:number},
  corner: string, dx: number, dy: number): Caption {
  const left = corner.includes('w'), top = corner.includes('n')
  const right = box.x + box.width, bottom = box.y + box.height
  const w = Math.min(left ? right : frame.width-box.x, Math.max(24, box.width + Math.round(left ? -dx : dx)))
  const h = Math.min(top ? bottom : frame.height-box.y, Math.max(16, box.height + Math.round(top ? -dy : dy)))
  return {...c, width:w/frame.width, height:h/frame.height,
    x:(left ? right-w/2 : box.x+w/2)/frame.width, y:(top ? bottom-h/2 : box.y+h/2)/frame.height}
}

export function paintCaption(widget: Widget, adjustedCanvas: HTMLCanvasElement, processedCanvas: HTMLCanvasElement, deviceCanvas: HTMLCanvasElement, color: number) {
  const area=textDecorationFrame(widget.decoration,widget.width,widget.height)
  const raster = (palette?: number) => area.width && area.height
    ? richTextRaster(widget,widget.cells[0][0].richText!,widget.style,area.width,area.height,'static',undefined,palette) : null
  const source = raster(), processed = source?.emojiColors ? raster(color) : source
  const runs=widget.decoration && decorationRuns(widget.decoration,widget.width,widget.height)
  for (const canvas of [adjustedCanvas,processedCanvas,deviceCanvas]) {
    const frame = canvas === adjustedCanvas ? source : processed
    const previewInk=(color:string)=>canvas!==deviceCanvas && color.toLowerCase()==='#ffffff' ? inkPreviewWhite : color
    const ctx = canvas.getContext('2d')!
    if (runs) {
      for (const {x,y,width,border} of runs) {
        const fill=border ? widget.style.borderColor : widget.style.background
        if (!fill || fill==='transparent') continue
        ctx.fillStyle=previewInk(fill)
        ctx.fillRect(widget.x+x,widget.y+y,width,1)
      }
    } else if (widget.style.background && widget.style.background !== 'transparent') {
      ctx.fillStyle = previewInk(widget.style.background)
      ctx.fillRect(widget.x,widget.y,widget.width,widget.height)
    }
    const textColor = previewInk(widget.style.color)
    ctx.fillStyle = textColor
    frame?.alpha.forEach((visible,i) => {
      if (!visible) return
      const emoji = frame.emojiColors?.[i]
      if (frame.emojiColors) ctx.fillStyle = emoji ? previewInk(emojiPixelCss(emoji)) : textColor
      ctx.fillRect(widget.x+area.x+i%frame.width,widget.y+area.y+Math.floor(i/frame.width),1,1)
    })
  }
}

export function imageDocument(base: HTMLCanvasElement, colorMode: Document['colorMode'], caption?: Widget): Document {
  const {width,height} = base
  const image: Widget = { id:'picture', name:'底图', kind:'image', x:0, y:0, width, height,
    image:base.toDataURL('image/png'), imageFit:'fit', imageDither:'source',
    cells:[[{text:''}]], style:{fontSize:12, bold:false, color:'#000000', background:'transparent'} }
  return { version:1, pageMode:'static', footerInset:0, width,height,colorMode, widgets:caption ? [image, caption] : [image] }
}
