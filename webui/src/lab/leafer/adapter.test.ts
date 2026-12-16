import { expect, it, vi } from 'vitest'
import { EditorCore, type Document } from '../../../../packages/inktag-editor-core/src/index'
import { mountScene } from './adapter'
import { inkColor } from './palette'
import { previewPaper } from './deviceEffect'
import { richTextRaster } from './richTextRenderer'

class Node {
  children: Node[]=[]
  attrs: Record<string,unknown>
  constructor(attrs:Record<string,unknown>={}){this.attrs=attrs}
  add(node:Node){this.children.push(node)}
  clear(){this.children=[]}
  set(attrs:Record<string,unknown>){Object.assign(this.attrs,attrs)}
  destroy(){}
  on(){}
  off(){}
  async export(){return {data:new Blob()}}
}
function scene(checked=true,rich=false,brand?:Parameters<typeof mountScene>[8],native=false){
  const core=new EditorCore({version:1,width:400,height:300,footerInset:0,pageMode:'static',widgets:[]} as Document)
  core.add('todo');core.selected!.cells=[[{text:'完成事项',checked,...(rich?{richText:{runs:[{text:'完成事项'}]}}:{})}]]
  if(native)core.doc.widgets.push({...core.selected!,id:'brand-native',kind:'native',native:{key:'edition:free',role:'edition'}} as never)
  core.deselect()
  const canvas=new Node(),raster=vi.fn(()=>({width:1,height:1,pixels:new Uint8Array([1])}))
  const renderer=mountScene({Path:Node,Group:Node,Box:Node,Rect:Node,Text:Node,PointerEvent:{}} as never,canvas as never,core,()=>{},1,raster,undefined,
    (widget, content, style, width, height, mode, firstBaseline) => widget.noteRows === undefined
      ? {width:10,height:10,pixels:new Uint8Array(100).fill(1)}
      : richTextRaster(widget, content, style, width, height, mode, firstBaseline),brand,true)
  const all=(node:Node):Node[]=>[node,...node.children.flatMap(all)]
  return {core,nodes:()=>all(canvas),renderer,raster}
}
it('centers a geometric tick inside the checkbox and strikes through completed plain text',()=>{
  const s=scene(),nodes=s.nodes()
  expect(nodes.some(n=>n.attrs.text==='✓')).toBe(false)
  const tick = nodes.filter(n => n.attrs.fill === previewPaper && n.attrs.height === 1)
  expect(tick.length).toBeGreaterThan(1)
  expect(tick.every(n => Number.isInteger(n.attrs.x) && Number.isInteger(n.attrs.y))).toBe(true)
  expect(nodes.find(n=>n.attrs.text==='完成事项')?.attrs.textDecoration).toBe('delete')
  expect(scene(false).nodes().find(n=>n.attrs.text==='完成事项')?.attrs.textDecoration).toBe('none')
})

it('keeps the checkbox red on red-capable screens and isolates it from a yellow row background', () => {
  const s = scene(false)
  const todo = s.core.doc.widgets[0]
  todo.style.background = '#ebc219'
  s.core.doc.colorMode = 3
  todo.height = 29
  todo.style.fontSize = 12
  const at = (x: number, width: number) => s.nodes().map(node => node.attrs).find(attrs => attrs.x === x && attrs.width === width)
  s.renderer.render()
  expect(at(4,12)).toMatchObject({fill:'#dc3026', y:9, height:12})
  expect(at(5,10)).toMatchObject({fill:previewPaper, y:10, height:10})
  s.renderer.render(false)
  expect(at(4,12)).toMatchObject({fill:'#dc3026', y:9})
  expect(at(5,10)).toMatchObject({fill:'#ffffff', y:10})
  todo.cells[0][0].checked = true
  s.renderer.render(false)
  expect(at(4,12)).toMatchObject({fill:'#dc3026'})
  expect(s.nodes().some(n => n.attrs.fill === '#ffffff' && n.attrs.height === 1)).toBe(true)
  s.core.doc.colorMode = 5
  s.renderer.render(false)
  expect(at(4,12)).toMatchObject({fill:'#000000'})
})

it('also strikes through rich-text rows and leaves unchecked rows alone',()=>{
  const checked=scene(true,true),unchecked=scene(false,true)
  const textRuns = (s: ReturnType<typeof scene>) => s.nodes().filter(n => n.attrs.width === 10 && n.attrs.height === 1 && n.attrs.fill === '#000000')
  expect(textRuns(checked)).toHaveLength(textRuns(unchecked).length + 1)
})
it('uses the managed badge instead of a saved base mark, including hidden Pro',()=>{
  const visible=vi.fn(()=>({x:330,y:280,width:1,height:1,pixels:new Uint8Array([2])}))
  const s=scene(false,false,visible,true)
  expect(visible).toHaveBeenCalledOnce();expect(s.raster).not.toHaveBeenCalled()
  const hidden=scene(false,false,()=>undefined,true)
  expect(hidden.raster).not.toHaveBeenCalled()
  expect(hidden.nodes().some(n=>n.attrs.text==='InkTag base')).toBe(false)
})
it('excludes the preview badge from actual image exports by default',async()=>{
  const badge=vi.fn(()=>({x:330,y:280,width:1,height:1,pixels:new Uint8Array([2])})),s=scene(false,false,badge)
  badge.mockClear();await s.renderer.exportPng()
  // Only the final editor redraw includes the badge, not render(false).
  expect(badge).toHaveBeenCalledOnce()
  badge.mockClear();await s.renderer.exportPng(true)
  expect(badge).toHaveBeenCalledTimes(2)
})

it('keeps ruled-note text and rules spaced by one line height in preview and export', async () => {
  const s = scene()
  s.core.add('note')
  const note = s.core.selected!
  note.style.borderColor = '#c12345'
  note.cells[0][0].text = 'A\nA\nA\nA'
  const fill = inkColor('#c12345', s.core.doc.colorMode)
  const rules = () => s.nodes().filter(node => node.attrs.fill === fill && node.attrs.height === 1 && node.attrs.width === note.width)
  s.renderer.render()
  expect(rules()).toHaveLength(4)
  expect(new Set(rules().map(node => node.attrs.width))).toEqual(new Set([note.width]))
  const positions = rules().map(node => Number(node.attrs.y))
  const pitch = positions[1] - positions[0]
  expect(pitch).toBe(2*note.style.fontSize)
  const textRows = () => {
    const group = s.nodes().find(node => node.attrs.x === 4 && node.children.some(child => child.attrs.fill === '#000000'))!
    return Array.from(new Set(group.children.map(child => Number(group.attrs.y) + Number(child.attrs.y)))).sort((a, b) => a - b)
  }
  const text = textRows()
  const firstRow = text.filter(y => y <= positions[0])
  expect(firstRow.length).toBeGreaterThan(0)
  expect(text).toEqual(positions.flatMap((_position, index) => firstRow.map(y => y + index * pitch)))
  const exportPng = vi.spyOn(Node.prototype, 'export').mockImplementationOnce(async () => {
    expect(rules().map(node => node.attrs.y)).toEqual(positions)
    expect(textRows()).toEqual(text)
    return { data: new Blob() }
  })
  try { await s.renderer.exportPng() } finally { exportPng.mockRestore() }
})
