import { effectiveCellStyle, type EditorCore } from '../../../../packages/inktag-editor-core/src/index'

export function gridAppearanceStyles(core: EditorCore) {
  const widget = core.selected!
  return core.gridCells.flatMap(({row, col}) => {
    const base = effectiveCellStyle(widget, row, col)
    const runs = widget.cells[row][col].richText?.runs
    return runs?.length ? runs.map(run => ({
      ...base, ...run.style, fontId: run.fontId ?? (run.style?.fontFamily ? undefined : base.fontId),
    })) : [base]
  })
}
