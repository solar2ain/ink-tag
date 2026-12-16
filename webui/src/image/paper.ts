import { tintPreviewWhite } from '../../../packages/inktag-client-core/src/paper-preview'

export function tintCanvasWhite(canvas:HTMLCanvasElement) {
  const context=canvas.getContext('2d')
  if (!context || !canvas.width || !canvas.height) return
  const image=context.getImageData(0,0,canvas.width,canvas.height)
  tintPreviewWhite(image.data)
  context.putImageData(image,0,0)
}
