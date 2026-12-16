// @vitest-environment jsdom
import { act, useReducer } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { EditorCore, parseDocument } from '../../../../packages/inktag-editor-core/src/index'
import { TextBoxSettings } from './TextBoxSettings'

it.each(['middle','bottom'] as const)('preserves %s alignment and frame across line style changes', async verticalAlign=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillText:vi.fn(),measureText:()=>({width:36}),getImageData:()=>({data:[]}),
  } as never)
  const host=document.createElement('div')
  document.body.append(host)
  const root=createRoot(host)
  const core=new EditorCore({version:1,width:400,height:300,widgets:[]})
  core.add('text')
  const widget=core.selected!
  const {x,y,width,height}=widget
  const content=widget.cells[0][0].richText!
  Object.assign(content,{verticalAlign,lineGap:7,padding:9,wrap:false})
  function Settings() {
    const [,refresh]=useReducer(value=>value+1,0)
    return <TextBoxSettings core={core} content={content} act={fn=>{fn();refresh()}}/>
  }
  try {
    await act(async()=>root.render(<Settings/>))
    const choose=async(name:string)=>act(async()=>[...host.querySelectorAll('button')].find(button=>button.textContent===name)!.click())
    await choose('横线纸')
    widget.noteRows=2
    widget.noteLineGap=15
    await choose('下划线')
    expect(widget).toMatchObject({x,y,width,height,savedNoteRows:2,noteLineGap:15})
    expect(parseDocument(JSON.stringify(core.doc)).widgets[0].cells[0][0].richText)
      .toMatchObject({verticalAlign,lineGap:7,padding:9,wrap:false,underline:true})
    await choose('横线纸')
    expect(widget.noteRows).toBe(2)
    expect(content.verticalAlign).toBe(verticalAlign)

    const gapMode = host.querySelector<HTMLSelectElement>('[aria-label="行距模式"]')!
    const gap = host.querySelector<HTMLInputElement>('[aria-label="行间距"]')!
    expect(gapMode.value).toBe('fixed')
    await act(async () => {
      gapMode.value = 'auto'
      gapMode.dispatchEvent(new Event('change', {bubbles:true}))
    })
    expect(widget.noteLineGap).toBeUndefined()
    expect(gap.value).toBe('24')
    await act(async () => {
      gapMode.value = 'fixed'
      gapMode.dispatchEvent(new Event('change', {bubbles:true}))
    })
    expect(content.lineHeight).toBe(24)
    await choose('无线条')
    expect(gapMode.value).toBe('fixed')
    expect(gap.value).toBe('24')
    await act(async () => {
      gapMode.value = 'auto'
      gapMode.dispatchEvent(new Event('change', {bubbles:true}))
    })
    expect(content.lineHeight).toBeUndefined()
  } finally {
    await act(async()=>root.unmount())
    host.remove()
    canvas.mockRestore()
    vi.unstubAllGlobals()
  }
})
