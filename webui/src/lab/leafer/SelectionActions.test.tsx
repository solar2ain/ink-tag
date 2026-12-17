// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect,it,vi } from 'vitest'
import { EditorCore } from '../../../../packages/inktag-editor-core/src/index'
import { weatherDocument } from './weatherTemplate'
import { SelectionActions, SelectionTools } from './SelectionTools'
import { LayerList } from './LayerList'

it('groups copy and delete while the layer can still lock and unlock',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  const core=new EditorCore(weatherDocument(400,300)),host=document.createElement('div'),root=createRoot(host)
  document.body.append(host);core.select(core.doc.widgets[0].id)
  const render=()=>root.render(<><SelectionTools core={core} act={fn=>{fn();render()}}/><SelectionActions core={core} act={fn=>{fn();render()}}/><LayerList core={core} act={fn=>{fn();render()}}/></>)
  const button=(text:string)=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===text)!
  try{
    await act(async()=>render())
    const group=host.querySelector('[aria-label="所选控件操作"]')!
    expect(Array.from(group.querySelectorAll('button'),button=>button.textContent)).toEqual(['复制控件','删除控件'])
    const lock=host.querySelector<HTMLInputElement>('.layer-row.active .layer-lock input')!
    await act(async()=>lock.click())
    expect(lock.checked).toBe(true)
    expect(button('删除控件').disabled).toBe(true)
    expect(button('复制控件').disabled).toBe(true)
    await act(async()=>lock.click())
    expect(lock.checked).toBe(false)
    expect(button('删除控件').disabled).toBe(false)
  }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals()}
})
