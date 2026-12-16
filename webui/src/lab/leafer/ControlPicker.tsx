import { useId, useLayoutEffect, useRef } from 'react'
import { ArrowRight, Circle, Diamond, Heart, Hexagon, Pentagon, Square, SquareRoundCorner, Star, Triangle, X } from 'lucide-react'
import type { Document } from '../../../../packages/inktag-editor-core/src/index'
import type { Decoration } from '../../../../packages/inktag-editor-core/src/shape'
import { shapeLabels } from './DecorationSelect'
import { stickers, stickerImage } from './stickers'

const icons = {rectangle:Square,rounded:SquareRoundCorner,ellipse:Circle,triangle:Triangle,
  star:Star,heart:Heart,diamond:Diamond,hexagon:Hexagon,pentagon:Pentagon,arrow:ArrowRight}

export function ControlPicker({kind,mode,addShape,addSticker,close}:{
  kind:'shape'|'sticker'; mode:Document['colorMode']; addShape:(value:Decoration)=>void
  addSticker:(sticker:typeof stickers[number])=>void; close:()=>void
}) {
  const id=useId(), dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const element=dialog.current!
    element.showModal()
    return ()=>element.close()
  },[])
  return <dialog ref={dialog} className="confirmation-dialog control-picker-dialog" aria-modal="true" aria-labelledby={id}
    onCancel={event=>{event.preventDefault();close()}} onClick={event=>{if (event.target===event.currentTarget) close()}}>
    <header><h2 id={id}>{kind==='shape'?'选择形状':'选择贴纸'}</h2>
      <button type="button" aria-label="关闭" autoFocus onClick={close}><X size={18}/></button>
    </header>
    {kind==='shape' ? <div className="picker-grid">
      {(Object.keys(icons) as Array<keyof typeof icons>).map(key=>{
        const Icon=icons[key]
        return <button key={key} onClick={()=>addShape(key==='rounded' ? {shape:'rectangle',radius:12,borderWidth:2} : {shape:key,borderWidth:2})}>
          <Icon size={23}/><span>{shapeLabels[key]}</span>
        </button>
      })}
    </div> : <div className="picker-grid sticker-grid">{stickers.map(sticker=><button key={sticker.name} onClick={()=>addSticker(sticker)}>
      <img alt="" src={stickerImage(sticker,mode)} width={40} height={40}/><span>{sticker.name}</span>
    </button>)}</div>}
  </dialog>
}
