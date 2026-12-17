import { Check, Eraser, Minus, Pencil, Plus, SquareDashedMousePointer } from 'lucide-react'
import { WidgetDecoration } from './WidgetDecoration'
import { CanvasImageControls } from './CanvasImageControls'
import { kindOf, gridWidget, locked, deviceMark, resizable, type EditorCore, type Document } from '../../../../packages/inktag-editor-core/src/index'
import { SelectionTools } from './SelectionTools'
import { LayerOrder } from './LayerList'
import { NativeInspector } from './NativeInspector'
import { VariableTextEditor } from './textBridge'
import { AppearancePanel } from './AppearancePanel'
import { SlotCarouselInspector } from './SlotCarouselInspector'
import { colorModes, inkColor, inksFor } from './palette'
import { WeatherPanel } from './WeatherPanel'
import { documentPageMode } from '../../../../packages/inktag-editor-core/src/index'
import { weatherLabels, type WeatherData } from '../../../../packages/inktag-editor-core/src/weather'

type Props = { core: EditorCore; act: (fn: () => unknown) => void; notice: (s: string) => void; imageRequest?: {id:string;nonce:number}; weather?:WeatherData; onWeather?:(data?:WeatherData)=>void; mobileTabs:boolean; onEdit: () => void; onEditFirstCell: () => void; onClearCell: () => void }
export function Inspector({ core, act, notice, imageRequest, weather, onWeather, mobileTabs, onEdit, onEditFirstCell, onClearCell }: Props) {
  const w = core.selected, s = core.selection
  const cell = w && s?.row !== undefined && s.col !== undefined ? w.cells[s.row]?.[s.col] : undefined
  const grid = w && gridWidget(w)
  const units = w && kindOf(w)==='table' ? '单元格' : '条目'
  const textEditing = Boolean(w && !w.hostWeather && !locked(w) && !core.multiple && !core.multiSelect && !w.native && (kindOf(w)==='text'||(cell&&['table','todo','list'].includes(kindOf(w)))))
  const screen=<details className="inspector-section screen-palette"><summary>画板色彩</summary><label>目标屏幕色彩<select aria-label="目标屏幕色彩" value={core.doc.colorMode ?? 2}
      onChange={e => act(() => core.change(doc => { doc.colorMode = Number(e.target.value) as Document['colorMode'] }))}>
      {colorModes.map(mode => <option value={mode.value} key={mode.value}>{mode.label}</option>)}
    </select></label><div className="palette-strip" aria-label="屏幕可用颜色">{inksFor(core.doc.colorMode).map(ink => <i key={ink.name} title={ink.name} style={{ background: ink.color }} />)}</div>
      <p className="field-hint">切换色板会重新处理图片。</p></details>
  const geometry=w&&!s?.cells&&<div className="geometry-panel" role="group" aria-label="位置与尺寸"><div className="metrics">{(['x','y','width','height'] as const).map((key, i) => <label className="number-field" key={`${w.id}-${key}`}>{['X','Y','宽度','高度'][i]}
        <input aria-label={['X','Y','宽度','高度'][i]} key={w[key]} type="number" disabled={locked(w) || (i > 1 && !resizable(w))} defaultValue={w[key]} onBlur={e => { if (e.target.value !== '') act(() => core.setFrame({ [key]: Number(e.target.value) })) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      </label>)}</div>
    </div>
  const decoration = <WidgetDecoration core={core} act={act}/>
  const table = w && kindOf(w) === 'table'
  const insertRow = cell ? '下方插入' : '末尾增加'
  const removeRow = cell ? '删除本行' : '删除末行'
  const insertCol = cell ? '右侧插列' : '增加列'
  const removeCol = cell ? '删除本列' : '删除末列'
  const completion = cell?.checked ? '标为未完成' : '标为完成'
  const structure = w && grid && !s?.cells && <div className="grid-structure">
    <div className="grid-structure-actions" role="group" aria-label={table ? '行操作' : '条目操作'}>
      <span>{w.cells.length} {table ? '行' : '项'}</span>
      <button type="button" disabled={w.cells.length >= 30} aria-label={insertRow} title={insertRow} onClick={() => act(() => core.structure('row'))}>
        <Plus size={13}/>{!table && (cell ? '插入' : '添加')}
      </button>
      <button type="button" disabled={w.cells.length <= 1} aria-label={removeRow} title={removeRow} onClick={() => act(() => core.structure('row', true))}>
        <Minus size={13}/>{!table && (cell ? '删本行' : '删末行')}
      </button>
      {kindOf(w) === 'todo' && cell && <button type="button" aria-pressed={Boolean(cell.checked)} aria-label={completion} title={completion} onClick={() => act(() => core.toggleChecked())}>
        <Check size={13}/>{cell.checked ? '取消完成' : '完成'}
      </button>}
      {!cell && !table && <button type="button" aria-label="编辑首个条目" title="编辑首个条目" onClick={onEditFirstCell}><Pencil size={13}/></button>}
    </div>
    {table && <div className="grid-structure-actions" role="group" aria-label="列操作">
      <span>{w.cells[0].length} 列</span>
      <button type="button" disabled={w.cells[0].length >= 30} aria-label={insertCol} title={insertCol} onClick={() => act(() => core.structure('col'))}><Plus size={13}/></button>
      <button type="button" disabled={w.cells[0].length <= 1} aria-label={removeCol} title={removeCol} onClick={() => act(() => core.structure('col', true))}><Minus size={13}/></button>
    </div>}
  </div>
  return <aside id="canvas-mobile-properties" className="property-panel properties" role={mobileTabs ? 'tabpanel' : undefined}
    aria-labelledby={mobileTabs ? 'canvas-tab-properties' : undefined}>
    <header className="properties-heading">
      <h2>{core.multiple ? `已选 ${core.selectedWidgets.length} 个图层` : cell && w?.kind!=='text' ? `内容 · ${s!.row! + 1} 行 ${s!.col! + 1} 列` : w?.name || '画板属性'}</h2>
      {w && <div className="properties-heading-actions">
        {!core.multiple && grid && cell && !locked(w) && <button type="button" className="properties-select-widget"
          aria-label="选整个控件" title="选整个控件" onClick={() => act(() => core.select(w.id))}>
          <SquareDashedMousePointer size={16} />
        </button>}
        <LayerOrder core={core} act={act} />
      </div>}
    </header>
    {core.multiple ? <>
      <p className="field-hint">{core.units.length === 1 ? '取消组合后可单独编辑。' : '拖动可整体移动。'}</p>
      <div className="selection-nudge" role="group" aria-label="微调所选位置">{([[-1,0,'左移'],[0,-1,'上移'],[0,1,'下移'],[1,0,'右移']] as const).map(([x,y,label]) => <button key={label} disabled={core.selectionLocked} onClick={() => act(() => core.nudge(x,y))}>{label} 1px</button>)}</div>
    </> : w ? <details className="inspector-section control-properties" key={w.id} open>
      <summary>控件属性</summary>
      {s?.cells && !locked(w) && <button type="button" onClick={() => act(() => core.endGridSelection())}>完成多选</button>}
      {locked(w) ? <p className="note">{deviceMark(w) ? '设备固定标识' : '解锁图层后可编辑。'}</p> : w.native ? <NativeInspector core={core} act={act} /> : w.imageSlots ? <SlotCarouselInspector key={w.id} core={core} act={act} /> : ['shape','sticker'].includes(kindOf(w)) ? null : kindOf(w) === 'stroke' ? <div className="text-box-row stroke-properties">
        <label>颜色<select aria-label="笔迹颜色" value={inkColor(w.style.color, core.doc.colorMode)} onChange={event => act(() => core.updateStyle({ color: event.target.value }))}>{inksFor(core.doc.colorMode).map(ink => <option key={ink.color} value={ink.color}>{ink.name}</option>)}</select></label>
        <span>笔宽 {w.stroke?.width ?? 1} px</span>
      </div> : w.hostWeather ? <><p>{weatherLabels[w.hostWeather.field]} · 内容随天气数据更新。</p><AppearancePanel core={core} act={act}/></> : s?.cells && !core.gridCells.length ? <p className="field-hint">点选画板上的{units}后即可批量修改。</p> : kindOf(w) !== 'image' ? <>
        {textEditing ? <VariableTextEditor key={`${w.id}-${s?.row??0}-${s?.col??0}`} core={core} act={act}
          structure={structure}
          actions={<div className="canvas-format-actions" role="group" aria-label="内容操作">
            <button type="button" aria-label="在画板上编辑文字" title="在画板上编辑文字" onClick={onEdit}><Pencil size={15}/></button>
            {grid && cell && <button type="button" aria-label={`清空${units}`} title={`清空${units}`} onClick={onClearCell}><Eraser size={15}/></button>}
          </div>}/> : <AppearancePanel core={core} act={act} />}
        {kindOf(w) === 'qr' && <label>二维码内容<textarea aria-label="二维码内容" maxLength={10000} value={w.cells[0][0].text} onChange={e => act(() => core.updateCellAt({ id: w.id, row: 0, col: 0 }, e.target.value))} /></label>}
        {!textEditing && structure}
      </> : <CanvasImageControls key={w.id} core={core} act={act} notice={notice} request={imageRequest} />}
      {!textEditing && decoration}
      {geometry}
    </details> : <p>选择控件开始编辑。</p>}
    <SelectionTools core={core} act={act} />
    {screen}
    {documentPageMode(core.doc)==='host-dynamic'&&onWeather&&<WeatherPanel core={core} act={act} data={weather} onData={onWeather}/>}
    {!w && documentPageMode(core.doc)==='host-dynamic' && <p className="note">请确认主机已安装所选字体。</p>}
    <details className="inspector-section help"><summary>操作与快捷键</summary>
      <h3>视图操作</h3>
      <p>灰色区域拖动：直接平移<br/>平移工具：整个画板可拖动<br/>单击空白：取消选中<br/>滚轮：围绕鼠标缩放<br/>空格＋拖动：在控件上平移<br/>鼠标中键：平移<br/>Shift＋滚轮：横向平移<br/>H / V：平移 / 选择工具</p>
      <h3>编辑操作</h3>
      <p>Ctrl / ⌘ + Z：撤销<br/>Ctrl / ⌘ + Shift + Z：重做<br/>Ctrl / ⌘ + C、V：复制粘贴<br/>方向键：1 px · Shift：10 px<br/>Ctrl / ⌘ + S：保存作品</p>
    </details>
  </aside>
}
