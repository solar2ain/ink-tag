import { describe, expect, it } from 'vitest'
import { decorationRuns, shapes, textDecorationFrame } from '../../../../packages/inktag-editor-core/src/shape'
import { EditorCore, parseDocument } from '../../../../packages/inktag-editor-core/src/index'

describe('canvas shape decorations',()=>{
  it.each(shapes)('%s produces fill and border confined to the frame',shape=>{
    const runs=decorationRuns({shape,radius:9,borderWidth:3},63,49)
    expect(runs.some(run=>run.border)).toBe(true)
    expect(runs.some(run=>!run.border)).toBe(true)
    expect(runs.every(run=>run.x>=0 && run.x+run.width<=63 && run.y>=0 && run.y<49)).toBe(true)
  })
  it.each(['rectangle','ellipse'] as const)('keeps text away from the %s border',shape=>{
    const decoration={shape,radius:20,borderWidth:5}
    const runs=decorationRuns(decoration,127,47)
    const box=textDecorationFrame(decoration,127,47)
    expect(box.width).toBeGreaterThan(0)
    expect(box.height).toBeGreaterThan(0)
    for(let y=box.y;y<box.y+box.height;y++){
      expect(runs.some(run=>!run.border&&run.y===y&&run.x<=box.x&&run.x+run.width>=box.x+box.width)).toBe(true)
    }
  })
  it('preserves editable shape settings through undo and document round trips',()=>{
    const core=new EditorCore({version:1,width:400,height:300,widgets:[]})
    core.add('shape')
    const shape=core.selected!
    core.change(()=>{shape.decoration={shape:'heart',borderWidth:4}})
    expect(parseDocument(JSON.stringify(core.doc)).widgets[0].decoration).toEqual({shape:'heart',borderWidth:4})
    core.undo()
    expect(core.selected?.decoration?.shape).toBe('rectangle')
  })
})
