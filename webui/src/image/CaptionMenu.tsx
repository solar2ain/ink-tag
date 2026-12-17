import { DecorationSelect } from '../lab/leafer/DecorationSelect'
import { AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, Pencil, Trash2 } from 'lucide-react'
import { CreationFontOptions, CreationFontSize } from '../lab/leafer/CreationFontFields'
import { inksFor } from '../lab/leafer/palette'
import { useTranslation } from '../preferences'
import type { Document, Widget } from '../../../packages/inktag-editor-core/src/index'
import type { Caption } from './caption'

export function CaptionMenu({caption, style, mode, pending, update, chooseFont, edit, remove}: {
  caption: Caption; style: Widget['style']; mode: Document['colorMode']; pending?: string
  update: (patch:Partial<Caption>)=>void; chooseFont:(font:string)=>void; edit:()=>void; remove:()=>void
}) {
  const t = useTranslation()
  const colors = inksFor(mode).map(ink=><option key={ink.color} value={ink.color}>{t(ink.name)}</option>)
  return <>
    <div className="caption-fonts">
      <select aria-label={t('文字字体')} aria-busy={Boolean(pending)} value={pending ?? caption.font ?? 'sans-serif'} onChange={e=>chooseFont(e.target.value)}>
        <CreationFontOptions mode="static" pending={pending}/>
      </select>
      <CreationFontSize label={t('字号')} mode="static" family={caption.font} value={caption.size} onChange={size=>update({size})}/>
      <button aria-label={t('加粗文字')} title={t('加粗文字')} aria-pressed={!!caption.bold} onClick={()=>update({bold:!caption.bold})}><Bold size={16}/></button>
    </div>
    <div className="caption-colors">
      <label>{t('文字')}<select aria-label={t('文字颜色')} value={style.color} onChange={e=>update({color:e.target.value})}>{colors}</select></label>
      <label>{t('背景')}<select aria-label={t('背景填充')} value={style.background} onChange={e=>update({background:e.target.value})}>
        <option value="transparent">{t('透明')}</option>{colors}
      </select></label>
    </div>
    <div className="caption-actions">
      {([['left','左对齐',AlignLeft],['center','居中',AlignCenter],['right','右对齐',AlignRight]] as const).map(([align,name,Icon])=>
        <button key={align} aria-label={t(name)} title={t(name)} aria-pressed={style.align===align} onClick={()=>update({align})}><Icon size={16}/></button>)}
      <div className="caption-more">
        <DecorationSelect text decoration={caption.decoration ?? (caption.background && caption.background!=='transparent' ? {shape:'rectangle'} : undefined)}
          onChange={decoration=>update({
            decoration:decoration && {...decoration,borderWidth:0},
            background:decoration ? (caption.background && caption.background!=='transparent' ? caption.background : '#ffffff') : 'transparent',
          })}/>
        <ChevronDown size={12} aria-hidden="true"/>
      </div>
      <button aria-label={t('编辑文字')} title={t('编辑文字')} onClick={edit}><Pencil size={16}/></button>
      <button title={t('删除文字')} aria-label={t('删除文字')} onClick={remove}><Trash2 size={16}/></button>
    </div>
  </>
}
