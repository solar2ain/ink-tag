import { useEffect, useState, type ImgHTMLAttributes } from 'react'
import { tintCanvasWhite } from '../image/paper'

export function PaperPreviewImage({src,...props}:ImgHTMLAttributes<HTMLImageElement>) {
  const [preview,setPreview]=useState<{source:string;url:string}>()
  useEffect(()=>{
    if (!src) return
    const image=new Image()
    image.onload=()=>{
      try {
        const canvas=document.createElement('canvas')
        canvas.width=image.naturalWidth
        canvas.height=image.naturalHeight
        canvas.getContext('2d')?.drawImage(image,0,0)
        tintCanvasWhite(canvas)
        setPreview({source:src,url:canvas.toDataURL('image/png')})
      } catch { /* A remote image may be displayed even when its pixels are unavailable. */ }
    }
    image.src=src
    return ()=>{image.onload=null}
  },[src])
  return <img {...props} src={preview?.source===src ? preview?.url : src}/>
}
