import { inkColor, inksFor } from './palette'
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Images, Maximize } from 'lucide-react'
import { documentPageMode, imageShapes, type CanvasImageAdjustments, type CanvasImageAlgorithm, type EditorCore, type ImageShape } from '../../../../packages/inktag-editor-core/src/index'
import { ImageAssetPicker } from '../../components/ImageAssetPicker'
import { ImageSlider } from '../../components/ImageSlider'
import { supportsWarmColors } from '../../image/warmColors'
import { readCanvasImage } from './imageRaster'

const shapeLabels: Record<ImageShape, string> = {
  rect: '矩形', rounded: '圆角矩形', ellipse: '圆形／椭圆', diamond: '菱形', 'diagonal-left': '斜切左半', 'diagonal-right': '斜切右半',
}

export function CanvasImageControls({core,act,notice,request}:{core:EditorCore;act:(fn:()=>unknown)=>void;notice:(message:string)=>void;request?:{id:string;nonce:number}}) {
  const input=useRef<HTMLInputElement>(null), epoch=useRef(0), [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const w=core.selected!
  const staticPage = documentPageMode(core.doc) === 'static'
  const adjustments=w.imageAdjustments??{contrast:1,strength:1,heavyInk:false},processing=Boolean(w.imageDither&&w.imageDither!=='source')
  const adjust=(value:Partial<CanvasImageAdjustments>)=>act(()=>core.change(()=>{w.imageAdjustments={...adjustments,...value}}))
  useEffect(()=>{epoch.current++;setBusy(false);setMessage('');setPicker(false);return()=>{epoch.current++}},[w.id])
  useEffect(()=>{if(request?.id===w.id)input.current?.click()},[request,w.id])
  const upload=async(file?:File)=>{
    if(!file)return
    const id=w.id, current=epoch.current
    setBusy(true);setMessage('正在读取图片…')
    try {
      const image=await readCanvasImage(file)
      if(current!==epoch.current)return
      act(()=>core.setImage(image.url,id));setMessage('图片已添加')
    } catch(error) {if(current===epoch.current){const text=error instanceof Error?error.message:'图片读取失败，请重试。';setMessage(text);notice(text)}}
    finally {if(current===epoch.current)setBusy(false)}
  }
  return <div className="canvas-image-controls">
    <label>背景<select aria-label="图片框背景" value={inkColor(w.style.background ?? 'transparent', core.doc.colorMode)}
      onChange={e=>act(()=>core.updateStyle({background:e.target.value}))}>
      <option value="transparent">透明</option>
      {inksFor(core.doc.colorMode).map(ink=><option key={ink.color} value={ink.color}>{ink.name}</option>)}
    </select></label>
    <input hidden data-canvas-image ref={input} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void upload(file)}} />
    <div className="image-source-actions"><button disabled={busy} onClick={()=>input.current?.click()}><ImagePlus />{busy?'正在读取…':w.image?'替换本地图片':'添加本地图片'}</button><button disabled={busy} onClick={()=>setPicker(true)}><Images />从素材库选择</button></div>
    {message&&<p role="status" className="image-import-status">{message}</p>}
    <div className="image-canvas-fit">
      <label>图片填充<select aria-label="图片填充" value={w.imageFit||'fit'} onChange={e=>act(()=>core.fitImage(e.target.value as 'fit'|'cover'))}><option value="fit">完整显示</option><option value="cover">铺满裁切</option></select></label>
      {staticPage ? <label>图片形状<select aria-label="图片形状" value={w.imageShape ?? 'rect'} onChange={e => {
        const shape = e.target.value as ImageShape
        act(() => core.change(() => { if (shape === 'rect') delete w.imageShape; else w.imageShape = shape }))
      }}>{imageShapes.map(shape => <option key={shape} value={shape}>{shapeLabels[shape]}</option>)}</select></label>
        : <button onClick={()=>act(()=>core.fillCanvasWithImage())}><Maximize />铺满画板</button>}
    </div>
    {staticPage && <button className="image-fill-canvas" onClick={()=>act(()=>core.fillCanvasWithImage())}><Maximize />铺满画板</button>}
    <section className="canvas-image-dither" aria-label="抖动处理">
      <div className="canvas-image-dither-header"><label>抖动算法<select aria-label="图片抖动算法" value={w.imageDither||'source'} onChange={e=>{
        const algorithm = e.target.value as CanvasImageAlgorithm
        act(() => core.change(() => {
          w.imageDither = algorithm
          if (algorithm === 'source' && w.imageAdjustments) delete w.imageAdjustments.warmColors
        }))
      }}>
        <option value="source">原图（不处理）</option><option value="auto">Hybrid 自适应</option><option value="floydSteinberg">Floyd-Steinberg</option><option value="atkinson">Atkinson</option><option value="bayer">Bayer 有序抖动</option><option value="none">仅色板量化</option>
      </select></label>
        <label className="lab-check"><input type="checkbox" aria-label="图片重色模式" checked={adjustments.heavyInk} disabled={!processing} onChange={e=>adjust({heavyInk:e.target.checked})}/>重色模式</label></div>
      <ImageSlider label="对比度" name="图片对比度" value={adjustments.contrast} display={adjustments.contrast.toFixed(1)} min={.5} max={2} step={.1} disabled={!processing} onChange={contrast=>adjust({contrast})} />
      <ImageSlider label="抖动强度" name="图片抖动强度" value={adjustments.strength} display={adjustments.strength.toFixed(1)} min={0} max={5} step={.1} disabled={!processing||w.imageDither==='none'} onChange={strength=>adjust({strength})} />
      {staticPage && supportsWarmColors(core.doc.colorMode ?? 2) && <label className="lab-check canvas-warm-colors">
        <input type="checkbox" checked={Boolean(adjustments.warmColors)} onChange={event => {
          const warmColors = event.target.checked
          act(() => core.change(() => {
            if (warmColors && !processing) w.imageDither = 'none'
            w.imageAdjustments = { ...adjustments, warmColors }
          }))
        }} />暖色模式</label>}
    </section>
    {picker&&<ImageAssetPicker close={()=>setPicker(false)} choose={asset=>void upload(new File([asset.blob],asset.name,{type:asset.type}))}/>}
  </div>
}
