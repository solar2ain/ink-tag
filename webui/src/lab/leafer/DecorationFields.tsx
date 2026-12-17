import type { Document, Style } from '../../../../packages/inktag-editor-core/src/index'
import type { Decoration } from '../../../../packages/inktag-editor-core/src/shape'
import { DecorationSelect } from './DecorationSelect'
import { inkColor, inksFor } from './palette'
import { LiveNumberInput } from './LiveNumberInput'
import { useTranslation } from '../../preferences'

export function DecorationFields({decoration,style,mode,text=false,compact=false,onChange}:{
  decoration?:Decoration; style:Partial<Style>; mode:Document['colorMode']; text?:boolean; compact?:boolean
  onChange:(decoration:Decoration|undefined,style?:Partial<Style>)=>void
}) {
  const t=useTranslation(), typeLabel=t(text?'文字底框':'形状')
  const options=inksFor(mode).map(ink=><option key={ink.color} value={ink.color}>{t(ink.name)}</option>)
  return <div className="decoration-fields">
    <label>{typeLabel}<DecorationSelect decoration={decoration} text={text} onChange={next=>onChange(next)}/></label>
    {decoration && <>
      {!text && <label>{t('填充')}<select aria-label={t('背景填充')} value={inkColor(style.background ?? 'transparent',mode)}
        onChange={e=>onChange(decoration,{background:e.target.value})}><option value="transparent">{t('透明')}</option>{options}</select></label>}
      {!compact && decoration.shape==='rectangle' && !!decoration.radius && <label>{t('圆角')}
        <LiveNumberInput label={t('圆角')} title={t('圆角')} min={1} max={120} value={decoration.radius ?? 0}
          onChange={radius=>onChange({...decoration,radius:Math.round(radius)})}/></label>}
      <label>{t('描边')}<select aria-label={t('边框颜色')} value={inkColor(style.borderColor ?? '#000000',mode)}
        onChange={e=>onChange({...decoration,borderWidth:decoration.borderWidth || 1},{borderColor:e.target.value})}>{options}</select></label>
      {!compact && <label>{t('线宽')}<LiveNumberInput label={t('边框粗细')} title={t('边框粗细')} min={0} max={120}
        value={decoration.borderWidth ?? 0} onChange={borderWidth=>onChange({...decoration,borderWidth:Math.round(borderWidth)})}/></label>}
    </>}
  </div>
}
