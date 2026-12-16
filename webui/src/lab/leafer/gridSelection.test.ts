import { describe, expect, it } from 'vitest'
import { cellFrame, drawPlan, EditorCore } from '../../../../packages/inktag-editor-core/src/index'

const create = () => new EditorCore({version:1,width:400,height:300,widgets:[]})

describe('grid control styling', () => {
  it.each(['list','todo'] as const)('defaults %s to transparent and applies whole-control changes to styled rows', kind => {
    const core=create()
    core.add(kind)
    expect(drawPlan(core.doc).map(item=>item.background)).toEqual(Array(3).fill('transparent'))
    const w=core.selected!
    w.cells[1][0]={text:'已完成',checked:true,style:{background:'#000000',fontSize:18},richText:{
      runs:[{text:'已完成',fontId:'wqy9-lunar',scale:2,style:{bold:true,color:'#b32025'}}],
    }}
    core.updateGridStyle({background:'#ebc219',fontFamily:'sans-serif',fontId:undefined})
    expect(drawPlan(core.doc).map(item=>item.background)).toEqual(Array(3).fill('#ebc219'))
    expect(drawPlan(core.doc).map(item=>item.fontFamily)).toEqual(Array(3).fill('sans-serif'))
    expect(w.cells[1][0]).toMatchObject({checked:true,style:{fontSize:18},richText:{
      runs:[{text:'已完成',style:{bold:true,color:'#b32025'}}],
    }})
    expect(w.cells[1][0].richText!.runs[0].scale).toBeUndefined()
    core.undo()
    expect(drawPlan(core.doc).map(item=>item.background)).toEqual(['transparent','#000000','transparent'])
  })

  it.each(['table','list','todo'] as const)('only edits marked %s cells and undoes the batch together', kind => {
    const core=create()
    core.add(kind)
    const w=core.selected!, before=drawPlan(core.doc).map(item=>item.background)
    if (kind==='table') expect(before).toEqual([...Array(3).fill('#b32025'),...Array(6).fill('#ffffff')])
    const positions=[{row:0,col:0},{row:2,col:w.cells[0].length-1}]
    core.startGridSelection()
    for (const {row,col} of positions) {
      const frame=cellFrame(w,row,col)
      core.toggleGridCellAt({x:frame.x+frame.width/2,y:frame.y+frame.height/2})
    }
    expect(core.gridCells).toEqual(positions)
    core.updateGridStyle({background:'#ebc219',fontSize:32})
    expect(drawPlan(core.doc).filter(item=>item.fontSize===32).map(({row,col,background})=>({row,col,background}))).toEqual(
      positions.map(position=>({...position,background:'#ebc219'})),
    )
    expect(drawPlan(core.doc).map(item=>item.background)).toEqual(before.map((color,i)=>i===0 || i===before.length-1 ? '#ebc219' : color))
    core.undo()
    expect(core.gridCells).toEqual(positions)
    expect(drawPlan(core.doc).map(item=>item.background)).toEqual(before)
  })

  it.each(['table','list','todo'] as const)('selects all of a %s on its outline or a row boundary', kind => {
    const core=create()
    core.add(kind)
    const w=core.selected!, col = kind === 'table' ? 1 : 0
    const first=cellFrame(w,0,0), next=cellFrame(w,1,col)
    const tap=(x:number,y:number)=>{core.down({x,y});core.up({x,y},4)}
    tap(first.x+30,first.y+10)
    expect(core.selection).toEqual({id:w.id,row:0,col:0})
    tap(next.x+30,next.y+10)
    expect(core.selection).toEqual({id:w.id,row:1,col})
    tap(next.x+30,next.y)
    expect(core.selection).toEqual({id:w.id})
    tap(first.x+30,first.y+10)
    tap(first.x+2,first.y+2)
    expect(core.selection).toEqual({id:w.id})
    if (kind === 'todo') {
      tap(first.x+10,first.y+10)
      expect(w.cells[0][0].checked).toBe(true)
      expect(core.selection).toEqual({id:w.id})
    }
  })
})
