import tokens from './data/ui-tokens.json'
import type { PaletteColor } from './image-processing'
import type { RgbaFrame } from './screen'

export const inkPreviewWhite = tokens['ink-preview-white']
const rgb = (offset:number) => Number.parseInt(inkPreviewWhite.slice(offset,offset+2),16)
export const inkPreviewWhiteRgb = [rgb(1), rgb(3), rgb(5)] as const

export function previewInkRgb(ink: PaletteColor) {
  return ink.rgb.every(channel=>channel===255) ? inkPreviewWhiteRgb : ink.perceived
}

/** Remap only the white of a presentation buffer, preserving its alpha and other ink. */
export function tintPreviewWhite(data:Uint8ClampedArray, white:readonly [number,number,number]=[255,255,255]) {
  for (let i=0;i<data.length;i+=4) {
    if (data[i]!==white[0] || data[i+1]!==white[1] || data[i+2]!==white[2]) continue
    data[i]=inkPreviewWhiteRgb[0]
    data[i+1]=inkPreviewWhiteRgb[1]
    data[i+2]=inkPreviewWhiteRgb[2]
  }
  return data
}

export function paperPreview(frame:RgbaFrame):RgbaFrame {
  return {width:frame.width,height:frame.height,data:tintPreviewWhite(new Uint8ClampedArray(frame.data))}
}
