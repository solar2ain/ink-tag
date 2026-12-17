import type { Widget } from '../../../../packages/inktag-editor-core/src/index'
import { defaultLineSpacing, singleLineHeight } from '../../../../packages/inktag-editor-core/src/richText'
import { measureTextRun, resolveLabText } from './richTextRenderer'
import { emojiFallbackRuns, textLines } from './textLines'

export function wrapNoteText(text: string, width: number, measure: (line: string) => number) {
  return textLines([{ text }], width, run => measure(run.text), true).map(line => line.map(run => run.text).join(''))
}

export function layoutRuledNote(widget: Widget) {
  const cell = widget.cells[0][0]
  const style = { ...widget.style, ...cell.style }
  const content = cell.richText
  const inset = Math.max(0, Math.min(content?.padding ?? 4, Math.floor((widget.width - 1) / 2)))
  const width = widget.width - inset * 2
  const runs = (content?.runs ?? [{ text: cell.text }])
    .flatMap(run => emojiFallbackRuns({ ...run, text: resolveLabText(widget, run.text) }))
  const singleHeight = singleLineHeight(style, runs)
  let ascent = 0, descent = 0, legacyHeight = singleHeight
  for (const run of runs) {
    const local = { ...style, ...run.style }
    const sample = measureTextRun({ ...run, text: '国Ag' }, local, true)
    ascent = Math.max(ascent, -sample.top - (run.baselineShift ?? 0))
    descent = Math.max(descent, sample.bottom + (run.baselineShift ?? 0))
    legacyHeight = Math.max(legacyHeight, sample.bottom - sample.top)
  }
  const pitch = content?.lineHeight ?? (widget.noteLineGap === undefined ? singleHeight * defaultLineSpacing : legacyHeight + widget.noteLineGap)
  const firstBaseline = Math.ceil(Math.max(ascent, pitch - 1 - descent))
  let tooWide = false
  const measure = (run: typeof runs[number]) => {
    const glyph = measureTextRun(run, { ...style, ...run.style }, true)
    return Math.max(glyph.right, glyph.advance) - Math.min(0, glyph.left)
  }
  const richLines = textLines(runs, width, measure, content?.wrap ?? true)
  const lines = richLines.map(line => {
    if (line.reduce((sum, run) => sum + (run.gap ?? 0) + measure(run), 0) > width) tooWide = true
    return line.map(run => run.text).join('')
  })
  const textRows = cell.text.length ? lines.length : 0
  const capacity = Math.floor(widget.height / pitch)
  const rows = Math.min(capacity, Math.max(widget.noteRows ?? 1, textRows))
  const space = Math.max(0, widget.height - rows * pitch)
  const top = content?.verticalAlign === 'bottom' ? space : content?.verticalAlign === 'middle' ? Math.floor(space / 2) : 0
  return { style, inset, width, pitch, firstBaseline, lines, richLines, top, rows, textRows, capacity, tooWide, hiddenRows: Math.max(0, textRows - capacity) }
}
