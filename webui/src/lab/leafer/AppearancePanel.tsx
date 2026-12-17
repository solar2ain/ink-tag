import { AlignLeft, AlignCenter, AlignRight, Bold, RotateCcw, Type } from 'lucide-react'
import { kindOf, gridWidget, documentPageMode, type EditorCore, type Style } from '../../../../packages/inktag-editor-core/src/index'
import { inkColor, inksFor } from './palette'
import { deviceGuiFontOptions } from '../../device-gui/model'
import { CreationFontOptions, CreationFontSize, creationFontValue } from './CreationFontFields'

import { gridAppearanceStyles } from './gridAppearance'

type Props = { core: EditorCore; act: (fn: () => unknown) => void }
export function AppearancePanel({ core, act }: Props) {
  const w = core.selected!, s = core.selection
  const cell = s?.row !== undefined && s.col !== undefined ? w.cells[s.row]?.[s.col] : undefined
  const header = kindOf(w) === 'table' && s?.row === 0
  const grid = gridWidget(w)
  const wholeTable = kindOf(w) === 'table' && s?.row === undefined && !s?.cells
  const bulk = grid && (Boolean(s?.cells) || s?.row === undefined)
  const targets = bulk ? core.gridCells : []
  const styles = bulk ? gridAppearanceStyles(core) : []
  const drawnDigits=w.hostWeather?.field==='day-number'
  const style = styles[0] ?? { ...w.style, ...cell?.style }
  const mixed = (key:keyof Style) => styles.some(other=>other[key]!==style[key])
  const fontMixed = mixed('fontFamily') || mixed('fontId')
  const boldMixed = styles.some(other => Boolean(other.bold) !== Boolean(style.bold))
  const mode = documentPageMode(core.doc)
  const change = (value: Partial<Style>) => act(() => bulk ? core.updateGridStyle(value) : core.updateStyle(value))
  const inks = inksFor(core.doc.colorMode)
  const colorField = (key: 'color' | 'background' | 'borderColor', label: string, name: string, fallback: string) => {
    const tableStyle = wholeTable && key !== 'color'
    const value = key==='color' && header ? cell?.style?.color || '#ffffff' : (tableStyle ? w.style[key] : style[key]) || fallback
    const uniform = !tableStyle && mixed(key) ? '' : inkColor(value, core.doc.colorMode)
    return <label>{label}<select aria-label={name} value={uniform} onChange={event => {
      const patch = { [key]: event.target.value }
      if (tableStyle) act(() => core.updateStyle(patch))
      else change(patch)
    }}>
      {!uniform && <option value="" disabled>混合</option>}
      {key === 'background' && <option value="transparent">透明</option>}
      {inks.map(ink => <option value={ink.color} key={ink.color}>{ink.name}</option>)}
    </select></label>
  }
  return <section className="inspector-section">
      <div className="section-heading"><h3><Type size={14} />文字</h3><span className="scope-badge">{s?.cells ? `已选 ${targets.length} ${kindOf(w)==='table'?'格':'项'}` : cell ? '当前单元格' : '整个控件'}</span></div>
      {drawnDigits&&<p className="field-hint">设备时钟数字</p>}
      <div className="rich-format-row" role="toolbar" aria-label="控件文字格式">
        {!drawnDigits && <select aria-label="字体" value={fontMixed ? '' : creationFontValue(style.fontId || style.fontFamily || 'sans-serif', mode)} onChange={e => {
          const value=e.target.value, device=deviceGuiFontOptions.find(font=>font.id===value)
          change(device ? { fontId:device.id, fontFamily:undefined }
            : { fontId:undefined, fontFamily:value })
        }}><CreationFontOptions mode={mode}/></select>}
        <CreationFontSize key={`${w.id}-${s?.row}-${s?.col}`} label="字号" family={fontMixed || style.fontId ? undefined : style.fontFamily}
          mode={mode} value={style.fontSize} mixed={mixed('fontSize')} onChange={size=>change({fontSize:size})}/>
        {!drawnDigits && <button type="button" aria-label="加粗文字"
          aria-pressed={boldMixed ? 'mixed' : Boolean(style.bold)} title={boldMixed ? '加粗文字（字重混合）' : '加粗文字'}
          onClick={()=>change({bold:boldMixed || !style.bold})}><Bold size={15}/></button>}
      </div>
      <div className="canvas-format-colors">
        {colorField('color', '文字', '文字颜色', '#191919')}
        {colorField('background', '背景', '背景填充', header ? '#b32025' : ['text','list','todo'].includes(kindOf(w)) ? 'transparent' : '#ffffff')}
        {kindOf(w) === 'table' && colorField('borderColor', '线条', '表格线条', '#191919')}
      </div>
      <div className="alignment-control"><span>对齐</span><div className="segmented-control" role="group" aria-label="文字对齐">{([
        ['left','左对齐',AlignLeft], ['center','居中',AlignCenter], ['right','右对齐',AlignRight],
      ] as const).map(([align, label, Icon]) => <button key={align} title={label} aria-label={label} aria-pressed={!mixed('align') && (style.align || 'center') === align} onClick={() => change({ align })}><Icon size={16} /></button>)}</div></div>
      {cell && <button className="inherit-style" onClick={() => act(() => core.resetCellStyle())}><RotateCcw size={13} />恢复控件默认样式</button>}
      {!cell && kindOf(w) === 'table' && <p className="field-hint">表头文字默认白色；选中单元格可单独设置。</p>}
    </section>
}
