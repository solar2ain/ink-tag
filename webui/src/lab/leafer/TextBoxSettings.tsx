import { ruledNoteLineGap, textLineHeightRange, type EditorCore, type RichText } from '../../../../packages/inktag-editor-core/src/index'
import { defaultLineSpacing, textLineHeight } from '../../../../packages/inktag-editor-core/src/richText'
import { LiveNumberInput } from './LiveNumberInput'
import { layoutRuledNote } from './ruledNote'
import { inksFor, inkColor } from './palette'

type Props = { core: EditorCore; content: RichText; act: (fn: () => unknown) => void }

export function TextBoxSettings({ core, content, act }: Props) {
  const widget = core.selected!
  const cell = widget.cells[0][0]
  const note = widget.noteRows !== undefined ? layoutRuledNote(widget) : undefined
  const mode = note ? 'ruled' : content.underline ? 'underline' : 'none'
  const change = (edit: (text: RichText) => void) => act(() => core.change(() => {
    cell.richText ??= content
    edit(cell.richText)
  }))
  const fixed = content.lineHeight !== undefined || (note ? widget.noteLineGap !== undefined : content.lineGap !== undefined)
  const style = { ...widget.style, ...cell.style }
  const lineHeight = note?.pitch ?? textLineHeight(content, style)
  const setLineHeight = (value?: number) => change(text => {
    text.lineHeight = value
    delete text.lineGap
    delete widget.noteLineGap
  })
  const wrap = content.wrap ?? Boolean(note)
  const setMode = (next: string) => {
    if (mode === next) return
    change(text => {
      text.underline = next === 'underline'
      if (next === 'ruled' || note) {
        // Keep the effective settings when switching between renderers with different defaults.
        text.wrap ??= wrap
        text.verticalAlign ??= note ? 'top' : 'middle'
        text.padding ??= note ? 4 : 0
      }
      if (next === 'ruled') {
        widget.noteRows = widget.savedNoteRows ?? 3
        if (text.lineGap !== undefined) widget.noteLineGap ??= Math.max(ruledNoteLineGap.min,text.lineGap)
        delete widget.savedNoteRows
      } else if (note) {
        widget.savedNoteRows = widget.noteRows
        delete widget.noteRows
      }
    })
  }
  return <div className="text-box-settings">
    <div className="text-box-row">
      <div className="text-rule-options" role="group" aria-label="线条样式">
        {([['none', '无线条'], ['underline', '下划线'], ['ruled', '横线纸']] as const).map(([value, label]) =>
          <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>)}
      </div>
      <label><input type="checkbox" checked={wrap} onChange={() => change(text => { text.wrap = !wrap })} />自动折行</label>
    </div>
    <div className="text-box-row">
      <div className="line-gap-options" role="group" aria-label="行距">
        <label>行距<select aria-label="行距模式" title={`自动按字号使用 ${defaultLineSpacing} 倍行距`} value={fixed ? 'fixed' : 'auto'}
          onChange={event => setLineHeight(event.target.value === 'fixed' ? Math.min(textLineHeightRange.max, lineHeight) : undefined)}>
          <option value="auto">自动</option>
          <option value="fixed">固定</option>
        </select></label>
        <label><LiveNumberInput label="行间距" title="相邻两行的基线距离" value={lineHeight}
          min={textLineHeightRange.min} max={textLineHeightRange.max} onChange={value => setLineHeight(Math.round(value))} />px</label>
      </div>
      {note && <div className="note-line-options">
        <label>线色<select aria-label="横线颜色" value={inkColor(widget.noteLineColor ?? widget.style.borderColor ?? '#191919', core.doc.colorMode)}
          onChange={event => change(() => { widget.noteLineColor = event.target.value })}>
          {inksFor(core.doc.colorMode).map(ink => <option key={ink.color} value={ink.color}>{ink.name}</option>)}
        </select></label>
        <label>预留<LiveNumberInput label="预留行数" title="至少保留的横线行数" value={widget.noteRows!}
          min={1} max={Math.max(1, note.capacity)} onChange={value => change(() => { widget.noteRows = Math.round(value) })} />行</label>
      </div>}
    </div>
    {note && <>
      <small>已用 {note.textRows} 行 · 显示 {note.rows} 行 · 最多 {note.capacity} 行</small>
      {(note.hiddenRows > 0 || note.tooWide || !note.capacity) && <p className="rich-warning" role="alert">
        {note.hiddenRows ? `有 ${note.hiddenRows} 行超出文本框。` : '文本框空间不足。'}可扩大文本框、减小字号或行距。
      </p>}
    </>}
  </div>
}
