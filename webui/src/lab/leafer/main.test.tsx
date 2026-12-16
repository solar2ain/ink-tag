import { inksFor } from './palette'
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Lab } from './main'
import { useDeviceStore } from '../../store/device'
import { makeScreenConfig } from '../../protocol/screen'
import type { EditorCore } from '../../../../packages/inktag-editor-core/src/index'

const mock=vi.hoisted(()=>({core:undefined as EditorCore|undefined,setBrandVisible:vi.fn(async(visible:boolean)=>useDeviceStore.setState({brandVisible:visible})),export:vi.fn(),sendCanvas:vi.fn(async()=>undefined),listStoredImages:vi.fn(async()=>undefined),put:vi.fn(async(_record:{document:string})=>undefined),delete:vi.fn(async()=>undefined),draftGet:vi.fn(async()=>undefined)}))
vi.mock('leafer-editor',()=>({Leafer:class{resize(){}destroy(){}}}))
vi.mock('./adapter',()=>({mountScene:(_e:unknown,_c:unknown,core:EditorCore)=>{mock.core=core;return {render:vi.fn(),viewport:vi.fn(),destroy:vi.fn(),exportPng:mock.export}}}))
vi.mock('./useViewport',()=>({useViewport:()=>({stage:{current:null},size:{width:600,height:500},view:{x:0,y:0,zoom:1},fit:vi.fn(),setHand:vi.fn(),handlers:{}})}))
vi.mock('./Inspector',()=>({Inspector:()=>null}))
vi.mock('./LayerList',()=>({LayerList:()=>null,LayerOrder:()=>null}))
vi.mock('../../components/ResizableEditorPanels',()=>({ResizableEditorPanels:({children}:{children:React.ReactNode})=><div>{children}</div>}))
vi.mock('../../protocol/client',()=>({inktagClient:{setBrandVisible:mock.setBrandVisible,sendCanvas:mock.sendCanvas,listStoredImages:mock.listStoredImages}}))
vi.mock('../../data/db',()=>({db:{pages:{put:mock.put},templates:{put:mock.put},canvasDrafts:{get:mock.draftGet,delete:mock.delete}}}))
let host:HTMLDivElement,root:Root
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();useDeviceStore.getState().resetDevice()
  Object.defineProperty(document,'fonts',{configurable:true,value:{ready:Promise.resolve(),load:async()=>[],addEventListener:vi.fn(),removeEventListener:vi.fn()}})
  vi.stubGlobal('createImageBitmap',async()=>({width:400,height:300,close:vi.fn()}))
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    drawImage: vi.fn(), fillText: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 12 }),
    getImageData: () => ({ data: new Uint8ClampedArray(0) }),
  } as never)
  vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/png;base64,AA==')
  mock.export.mockResolvedValue(new Blob())
  host=document.createElement('div');document.body.append(host);root=createRoot(host)
})
afterEach(async()=>{await act(async()=>root.unmount());host.remove();useDeviceStore.getState().resetDevice();vi.restoreAllMocks();vi.unstubAllGlobals()})
async function setup(){
  const router=createMemoryRouter([{path:'/edit',element:<Lab initialTemplateId="blank" initialWidth={400} initialHeight={300} initialPageMode="static"/>},{path:'/create',element:<p>模板库</p>}],{initialEntries:['/edit']})
  await act(async()=>root.render(<RouterProvider router={router}/>))
  return router
}
const click=async(text:string)=>act(async()=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent===text)!.click())
it('sends an unsaved static template with no font/package or page-library admission',async()=>{
  useDeviceStore.setState({connection:'connected',deviceId:'virtual',screen:makeScreenConfig({driver:0x13,color:2,transform:0,width:400,height:300,visibleX:0,visibleY:0,visibleWidth:400,visibleHeight:300})})
  await setup();await click('文字');await click('发送到设备');await click('开始发送')
  expect(mock.sendCanvas).toHaveBeenCalledOnce();expect(mock.put).not.toHaveBeenCalled()
  expect(mock.export).toHaveBeenCalledWith(false)
  expect(mock.core!.doc.widgets).toHaveLength(1)
})
it('adds one wrapping static text box from both toolbars', async () => {
  await setup()
  expect(host.querySelector('[aria-label="添加多行文本"]')).toBeNull()
  for (const label of ['文本框', '文字']) {
    await click(label)
    expect(mock.core!.selected!.cells[0][0].richText?.wrap).toBe(true)
    expect(mock.core!.selected!.noteRows).toBeUndefined()
    expect(host.querySelector('[aria-label="文字样式"] [aria-label="编辑文字"]')).not.toBeNull()
    expect(host.querySelector('.canvas-widget-actions')).toBeNull()
  }
})
it('opens an informative offline send chooser without saving or attempting BLE',async()=>{
  await setup();await click('发送到设备')
  expect(document.body.textContent).toContain('当前画面无需保存')
  expect([...document.querySelectorAll('button')].find(b=>b.textContent==='开始发送')?.disabled).toBe(true)
  expect(mock.sendCanvas).not.toHaveBeenCalled();expect(mock.put).not.toHaveBeenCalled()
})
it('saves a page to the library before leaving the editor',async()=>{
  const router=await setup();await click('文字')
  await act(async()=>host.querySelector<HTMLAnchorElement>('[aria-label="返回模板"]')!.click())
  expect(router.state.location.pathname).toBe('/edit');await click('保存并离开')
  expect(router.state.location.pathname).toBe('/create')
  expect(mock.put).toHaveBeenCalledOnce()
  expect(mock.put.mock.calls[0][0]).toMatchObject({preview:'data:image/png;base64,AA=='})
  expect(JSON.parse(mock.put.mock.calls[0][0].document).widgets).toHaveLength(1)
})
it('preserves the todo row selection when its inline text commits on blur',async()=>{
  await setup();await click('待办事项');await click('编辑格子')
  await act(async()=>document.querySelector<HTMLInputElement>('[aria-label="单元格内容"]')!.blur())
  expect(mock.core!.selection).toMatchObject({row:0,col:0})
  mock.core!.toggleChecked()
  expect(mock.core!.selected!.cells[0][0].checked).toBe(true)
})

it('follows four and six color screens even if their dimensions did not change',async()=>{
  const router=createMemoryRouter([{path:'/edit',element:<Lab embedded initialTemplateId="blank" initialWidth={400} initialHeight={300}/> }],{initialEntries:['/edit']})
  await act(async()=>root.render(<RouterProvider router={router}/>))
  for (const color of [3,10]) {
    await act(async()=>useDeviceStore.setState({connection:'connected',deviceId:'virtual',screen:makeScreenConfig(
      {driver:0x13,color,transform:0,width:400,height:300,visibleX:0,visibleY:0,visibleWidth:400,visibleHeight:300})}))
    expect(mock.core!.doc.colorMode).toBe(color)
    expect(inksFor(mock.core!.doc.colorMode).length).toBe(color===3?4:6)
  }
})

it('lets a connected Pro device toggle the InkTag mark using the device setting',async()=>{
  useDeviceStore.setState({connection:'connected',brandVisible:true,activation:{phase:'active',edition:'advanced'}})
  await setup()
  const toggle=host.querySelector<HTMLInputElement>('.brand-checkbox input')!
  expect(toggle.checked).toBe(true)
  await act(async()=>toggle.click())
  expect(mock.setBrandVisible).toHaveBeenCalledWith(false)
  expect(toggle.checked).toBe(false)
})

it('copies the selected text box directly from its popup',async()=>{
  await setup()
  await click('文本框')
  const core=mock.core!, original=core.selected!
  await act(async()=>host.querySelector<HTMLButtonElement>('.canvas-text-popover [aria-label="复制控件"]')!.click())
  expect(core.doc.widgets).toHaveLength(2)
  expect(core.selected!.id).not.toBe(original.id)
  expect(core.selected!.cells).toEqual(original.cells)
  expect(core.selected!.style).toEqual(original.style)
})
