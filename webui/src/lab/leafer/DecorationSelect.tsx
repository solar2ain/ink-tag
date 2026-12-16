import { shapes, type Decoration, type Shape } from '../../../../packages/inktag-editor-core/src/shape'
import { useTranslation } from '../../preferences'

export const shapeLabels: Record<Shape | 'rounded',string> = {
  rectangle:'矩形', rounded:'圆角矩形', ellipse:'圆形／椭圆', triangle:'三角形', star:'星星',
  heart:'心形', diamond:'菱形', hexagon:'六边形', pentagon:'五边形', arrow:'箭头',
}

export function DecorationSelect({decoration,text=false,onChange}:{
  decoration?:Decoration; text?:boolean; onChange:(decoration:Decoration|undefined)=>void
}) {
  const t=useTranslation()
  const current=decoration?.shape==='rectangle' && decoration.radius ? 'rounded' : decoration?.shape
  const options=['rectangle','rounded',...(text ? ['ellipse'] as const : shapes.slice(1))] as const
  return <select aria-label={t(text?'文字底框':'形状')} value={current ?? (text?'':'rectangle')}
    onChange={event=>{
      const preset=event.target.value
      if (!preset) onChange(undefined)
      else if (preset==='rounded') onChange({...decoration,shape:'rectangle',radius:decoration?.radius || 12})
      else onChange({...decoration,shape:preset as Shape,radius:preset==='rectangle'?0:decoration?.radius})
    }}>
    {text && <option value="">{t('无底框')}</option>}
    {options.map(shape=><option key={shape} value={shape}>{t(shapeLabels[shape])}</option>)}
  </select>
}
