export interface InkTagImageData {
  width: number
  height: number
  data: Uint8ClampedArray
}
export const FOUR_COLOR_PHOTO_CONTRAST: number
export function defaultImageContrast(preset: string, color: number): number
export function prepareFourColorPhoto<T extends InkTagImageData>(image: T): T
export function adjustBrightness<T extends InkTagImageData>(image: T, amount?: number): T
export function adjustContrast<T extends InkTagImageData>(image: T, factor: number): T
export function ditherImage(
  image: InkTagImageData, algorithm: string, strength: number, colorMode: string,
  options?: { heavyInk?: boolean; gray4Darken?: number },
): InkTagImageData
