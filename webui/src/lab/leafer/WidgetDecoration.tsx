import { kindOf, locked, type EditorCore } from '../../../../packages/inktag-editor-core/src/index'
import { DecorationFields } from './DecorationFields'

export function WidgetDecoration({core,act,compact=false}:{
  core:EditorCore; act:(fn:()=>unknown)=>void; compact?:boolean
}) {
  const widget=core.selected
  if (!widget || locked(widget) || core.multiple || widget.native || widget.hostWeather) return null
  const kind=kindOf(widget), text=kind==='text'
  if (!text && kind!=='shape') return null
  const cell=text ? widget.cells[0][0] : undefined
  const appearance={...widget.style,...cell?.style}
  const fields=<DecorationFields compact={compact} decoration={widget.decoration} style={appearance} mode={core.doc.colorMode} text={text}
      onChange={(decoration,style)=>act(()=>core.change(()=>{
        if (text && !style) {
          if (!decoration) style={background:'transparent'}
          else if (!widget.decoration) {
            decoration={...decoration,borderWidth:1}
            style={background:appearance.background ?? 'transparent'}
          }
        }
        widget.decoration=decoration
        if (style?.borderColor && cell && !widget.noteLineColor)
          widget.noteLineColor=appearance.borderColor ?? '#191919'
        if (style && cell) cell.style={...cell.style,...style}
        else if (style) widget.style={...widget.style,...style}
      }))}/>
  if (compact) return fields
  return <div className={text ? 'decoration-properties text-decoration-properties' : 'decoration-properties'}>{fields}</div>
}
