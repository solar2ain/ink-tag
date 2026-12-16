// Linear-light sRGB and its relative luminance coefficients.
const linearSrgb = Float32Array.from({ length: 256 }, (_, byte) => {
  const channel = byte / 255
  return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
})
const luminance = (r: number, g: number, b: number) => .2126 * r + .7152 * g + .0722 * b
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const encodeSrgb = (value: number) => 255 * (value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055)

/** Map saturated cool colors to the supported inks before palette quantization. */
export function supportsWarmColors(color: number) {
  return color === 2 || color === 3
}

export function remapCoolColors(pixels: Uint8ClampedArray, color: number) {
  if (!supportsWarmColors(color)) return
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const chroma = max - min
    if (!pixels[offset + 3] || r === max || chroma < 18) continue
    const hue = max === g ? 120 + 60 * (b - r) / chroma : 240 + 60 * (r - g) / chroma
    const weight = Math.max(0, Math.min(1, (hue - 78) / 30, (270 - hue) / 30, (chroma - 18) / 36))
    if (!weight) continue
    const red = linearSrgb[r], green = linearSrgb[g], blue = linearSrgb[b]
    const light = luminance(red, green, blue)
    // Yellow handles green, cyan and bright blues on BWRY. Dark blue retains
    // a red accent. BWR uses a restrained red ramp against neutral tones.
    const yellow = color === 3 ? Math.max(clamp((219 - hue) / 24), clamp((light - .10) / .19)) : 0
    const inkLight = luminance(1, yellow, 0)
    const saturation = color === 3 ? 1 : .73
    // Shade toward black or tint toward white to match the input luminance.
    // A neutral of that same luminance softens the red on three-color panels.
    const shade = Math.min(1, light / inkLight)
    const tint = Math.max(0, (light - inkLight) / (1 - inkLight))
    const base = (1 - saturation) * light + saturation * tint
    const range = saturation * (shade - tint)
    pixels[offset] = encodeSrgb(red + weight * (base + range - red))
    pixels[offset + 1] = encodeSrgb(green + weight * (base + range * yellow - green))
    pixels[offset + 2] = encodeSrgb(blue + weight * (base - blue))
  }
}
