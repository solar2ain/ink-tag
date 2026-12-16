import type { Document } from '../../../../packages/inktag-editor-core/src/index'
import { stickers, stickerTiles, type StickerId } from '../../../../packages/inktag-editor-core/src/stickers'

export { stickers } from '../../../../packages/inktag-editor-core/src/stickers'

const thumbnailSize=80

function thumbnailCanvas() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=thumbnailSize
  return canvas
}

function paintSticker(ctx:CanvasRenderingContext2D,id:StickerId,mode:Document['colorMode']) {
  ctx.clearRect(0,0,thumbnailSize,thumbnailSize)
  for (const {x,y,width,height,color} of stickerTiles(id,thumbnailSize,thumbnailSize,mode)) {
    ctx.fillStyle=color
    ctx.fillRect(x,y,width,height)
  }
}

export function stickerImage(sticker:typeof stickers[number],mode:Document['colorMode']) {
  const canvas=thumbnailCanvas()
  paintSticker(canvas.getContext('2d')!,sticker.id,mode)
  return canvas.toDataURL('image/png')
}

/** Match the original built-in art so ordinary images with the same name stay untouched. */
export async function upgradeLegacyStickers(doc:Document) {
  const supportedModes=[1,2,3,4,5,6,7,8,9,10,11] as const
  for (const widget of doc.widgets) {
    if (widget.kind!=='image' || widget.imageDither!=='source' || widget.imageFit!=='fit' ||
        widget.imageSlots || widget.imageShape || widget.imageAdjustments || widget.style.background ||
        !widget.image?.startsWith('data:image/png;base64,')) continue
    const sticker=stickers.find(item=>item.name===widget.name)
    if (!sticker) continue
    try {
      const bitmap=await createImageBitmap(await (await fetch(widget.image)).blob())
      try {
        if (bitmap.width!==thumbnailSize || bitmap.height!==thumbnailSize) continue
        const ctx=thumbnailCanvas().getContext('2d',{willReadFrequently:true})!
        ctx.drawImage(bitmap,0,0)
        const previous=ctx.getImageData(0,0,thumbnailSize,thumbnailSize).data
        const matches=[doc.colorMode,...supportedModes.filter(mode=>mode!==doc.colorMode)].some(mode=>{
          paintSticker(ctx,sticker.id,mode)
          return ctx.getImageData(0,0,thumbnailSize,thumbnailSize).data.every((value,index)=>value===previous[index])
        })
        if (!matches) continue
        widget.kind='sticker'
        widget.stickerId=sticker.id
        delete widget.image
        delete widget.imageDither
        delete widget.imageFit
      } finally { bitmap.close() }
    } catch { /* Keep the saved image when it cannot be identified. */ }
  }
}
