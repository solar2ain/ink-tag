import { expect, it } from 'vitest'
import { layoutRuledNote, wrapNoteText } from './ruledNote'
import { EditorCore, parseDocument } from '../../../../packages/inktag-editor-core/src/index'

it('wraps Chinese without deleting hard breaks or splitting a surrogate pair', () => {
  expect(wrapNoteText('甲乙丙丁\n\nAB😀C\r\n', 2, line => Array.from(line).length))
    .toEqual(['甲乙', '丙丁', '', 'AB', '😀C', ''])
})

it('preserves a cell even if the grapheme alone exceeds its available width', () => {
  expect(wrapNoteText('一二', 1, line => line.length * 10)).toEqual(['一', '二'])
})

it('preserves the overflow text and reserved rows in the document history and file', () => {
  const core = new EditorCore({ version: 1, pageMode: 'static', width: 400, height: 300, widgets: [] })
  core.add('note')
  const note = core.selected!
  expect(layoutRuledNote(note).rows).toBe(3)
  const source = '第一行\n'.repeat(24) + '最后一行'
  core.updateCellAt({ id: note.id, row: 0, col: 0 }, source)
  const layout = layoutRuledNote(note)
  expect(layout.hiddenRows).toBeGreaterThan(0)
  expect(layout.rows).toBe(layout.capacity)
  expect(parseDocument(JSON.stringify(core.doc)).widgets[0]).toMatchObject({ noteRows: 3, cells: [[{ text: source }]] })
  expect(() => parseDocument(JSON.stringify({ ...core.doc, widgets: [{ ...note, noteRows: 0 }] }))).toThrow('Invalid widget')
  core.undo()
  expect(core.selected!.cells[0][0].text).toBe('')
  core.redo()
  expect(core.selected!.cells[0][0].text).toBe(source)
})

it('scales the rule spacing with font size and pins a fixed baseline distance', () => {
  const core = new EditorCore({ version: 1, pageMode: 'static', width: 400, height: 300, widgets: [] })
  core.add('note')
  const note = core.selected!
  note.cells[0][0].text = '第一行\n第二行'
  const original = layoutRuledNote(note)
  expect(original.pitch).toBe(24)
  for (const fontSize of [18, 24]) {
    note.style.fontSize = fontSize
    expect(layoutRuledNote(note).pitch).toBe(2*fontSize)
  }
  note.style.fontSize = 12
  core.change(() => { note.cells[0][0].richText = { runs: [{text: note.cells[0][0].text}], lineHeight: 32 } })
  const restored = parseDocument(JSON.stringify(core.doc)).widgets[0]
  const updated = layoutRuledNote(restored)
  expect(updated.pitch).toBe(32)
  expect(updated.lines).toEqual(original.lines)
  expect(updated.capacity).toBeLessThan(original.capacity)
  restored.style.fontSize = 24
  expect(layoutRuledNote(restored).pitch).toBe(32)
  for (const lineHeight of [0, 241, 23.5]) {
    restored.cells[0][0].richText!.lineHeight = lineHeight
    expect(() => parseDocument(JSON.stringify({ ...core.doc, widgets: [restored] }))).toThrow('Invalid widget')
  }
  delete restored.cells[0][0].richText!.lineHeight
  restored.noteLineGap = 22
  expect(layoutRuledNote(restored).pitch).toBeGreaterThan(24)
  for (const noteLineGap of [3, 41, 10.5]) {
    expect(() => parseDocument(JSON.stringify({ ...core.doc, widgets: [{ ...restored, noteLineGap }] }))).toThrow('Invalid widget')
  }
})
