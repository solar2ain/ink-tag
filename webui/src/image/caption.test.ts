// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest'
import { imageDocument, captionWidget, resizeCaption } from './caption'
import { parseDocument } from '../../../packages/inktag-editor-core/src/index'

afterEach(()=>vi.restoreAllMocks())
it('keeps the processed base and the draggable caption independently editable',()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({measureText:()=>({width:60}),fillText:vi.fn(),getImageData:()=>({data:[]})} as never)
  const base=document.createElement('canvas')
  base.width=400; base.height=300
  base.toDataURL=()=> 'data:image/png;base64,AA=='
  const caption=captionWidget({text:'今天',size:24,color:'#000000',x:1,y:0},400,300,10)
  expect(caption.x+caption.width).toBe(400)
  expect(caption.y).toBe(0)
  const doc=parseDocument(JSON.stringify(imageDocument(base,10,caption)))
  expect(doc.widgets[0]).toMatchObject({kind:'image',width:400,height:300,imageDither:'source',image:base.toDataURL()})
  expect(doc.widgets[1].cells[0][0].richText?.runs[0].text).toBe('今天')
  expect(imageDocument(base,3).widgets).toHaveLength(1)
  const resized=resizeCaption({text:'今天',size:24,color:'#000000',x:1,y:0},caption,base,'sw',40,30)
  const next=captionWidget({...resized,align:'right',background:'#ffffff',bold:true,font:'wqy9-lunar'},400,300,10)
  expect(next.width).toBe(caption.width-40)
  expect(next.height).toBe(caption.height+30)
  expect(next.x+next.width).toBe(400)
  expect(next.style).toMatchObject({fontId:'wqy9-lunar',align:'right',background:'#ffffff',bold:true})
  expect(parseDocument(JSON.stringify(imageDocument(base,10,next))).widgets[1].style).toMatchObject({fontId:'wqy9-lunar',align:'right'})
})
