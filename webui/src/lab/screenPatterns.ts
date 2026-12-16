import { paletteForColor } from '../image/processing'

type CanvasFactory = () => HTMLCanvasElement
export type ScreenTestKind = 'comprehensive' | 'palette' | 'font' | 'bounds' | 'grid'

function createCanvas(width: number, height: number, factory: CanvasFactory) {
  const canvas = factory()
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.fillStyle = '#111'
  context.strokeStyle = '#111'
  return { canvas, context }
}

export function testPatternPalette(color: number) {
  return paletteForColor(color).map(({ rgb }) => `rgb(${rgb.join(',')})`)
}

function paletteCanvas(width: number, height: number, color: number, factory: CanvasFactory) {
  const { canvas, context } = createCanvas(width, height, factory)
  const colors = testPatternPalette(color)
  colors.forEach((value, index) => {
    const x = Math.floor(index * width / colors.length)
    const next = Math.floor((index + 1) * width / colors.length)
    context.fillStyle = value
    context.fillRect(x, 0, next - x, height * .72)
    context.fillStyle = index === 0 ? '#fff' : '#111'
    context.font = `bold ${Math.max(10, Math.floor(width / 28))}px sans-serif`
    context.fillText(String(index + 1), x + 8, 24)
  })
  context.fillStyle = '#fff'
  context.fillRect(0, height * .72, width, height * .28)
  context.fillStyle = '#111'
  context.font = `bold ${Math.max(12, Math.floor(width / 18))}px sans-serif`
  context.fillText('INKTAG COLOR TEST', width * .05, height * .87)
  return canvas
}

function fontCanvas(width: number, height: number, factory: CanvasFactory) {
  const { canvas, context } = createCanvas(width, height, factory)
  const lines = ['InkTag 字体测试', '天地玄黄  ABC xyz', '0123456789  12:34', '，。！？ @ # % &']
  const sizes = [Math.max(20, width * .085), Math.max(15, width * .055), Math.max(12, width * .045), Math.max(10, width * .035)]
  let y = height * .15
  lines.forEach((line, index) => {
    context.font = `${index === 0 ? 'bold ' : ''}${Math.floor(sizes[index])}px "Microsoft YaHei", sans-serif`
    context.fillText(line, width * .06, y)
    y += height * .22
  })
  return canvas
}

function boundsCanvas(width: number, height: number, factory: CanvasFactory) {
  const { canvas, context } = createCanvas(width, height, factory)
  const margin = Math.max(3, Math.floor(Math.min(width, height) * .025))
  context.lineWidth = Math.max(2, margin / 2)
  context.strokeRect(margin, margin, width - margin * 2, height - margin * 2)
  context.font = `bold ${Math.max(12, Math.floor(width / 18))}px sans-serif`
  context.fillText('0,0  TL', margin * 2, margin * 3)
  const labels = [['TR', width - margin * 5, margin * 3], ['BL', margin * 2, height - margin * 2], ['BR', width - margin * 5, height - margin * 2]] as const
  labels.forEach(([label, x, y]) => context.fillText(label, x, y))
  context.beginPath(); context.moveTo(width / 2, margin); context.lineTo(width / 2, height - margin); context.moveTo(margin, height / 2); context.lineTo(width - margin, height / 2); context.stroke()
  context.fillStyle = '#d92e2e'
  context.fillRect(width * .46, height * .46, width * .08, height * .08)
  return canvas
}

function gridCanvas(width: number, height: number, factory: CanvasFactory) {
  const { canvas, context } = createCanvas(width, height, factory)
  const cell = Math.max(4, Math.floor(Math.min(width, height) / 18))
  for (let y = 0; y < height; y += cell) for (let x = 0; x < width; x += cell) {
    if (((x / cell) + (y / cell)) % 2 === 0) context.fillRect(x, y, cell, cell)
  }
  context.fillStyle = '#fff'; context.fillRect(width * .18, height * .36, width * .64, height * .28)
  context.strokeStyle = '#111'; context.lineWidth = 1
  for (let x = width * .2; x <= width * .8; x += Math.max(2, width / 80)) { context.beginPath(); context.moveTo(x, height * .38); context.lineTo(x, height * .62); context.stroke() }
  return canvas
}

function comprehensiveCanvas(width: number, height: number, color: number, factory: CanvasFactory) {
  const { canvas, context } = createCanvas(width, height, factory)
  const colors = testPatternPalette(color)
  const margin = Math.max(3, Math.round(Math.min(width, height) * .018))
  const top = Math.max(30, Math.round(height * .23))
  const bottom = Math.round(height * .76)
  const swatchWidth = (width - margin * 2) / colors.length

  context.lineWidth = Math.max(2, Math.round(Math.min(width, height) / 120))
  context.strokeRect(margin, margin, width - margin * 2, height - margin * 2)
  colors.forEach((value, index) => {
    context.fillStyle = value
    context.fillRect(Math.round(margin + index * swatchWidth), margin, Math.ceil(swatchWidth), top - margin)
  })
  context.fillStyle = '#111'
  context.textBaseline = 'top'
  context.font = `bold ${Math.max(12, Math.floor(width / 18))}px "Microsoft YaHei", sans-serif`
  context.fillText('InkTag 综合测试', margin * 3, top + margin)
  context.font = `${Math.max(10, Math.floor(width / 28))}px "Microsoft YaHei", sans-serif`
  context.fillText('天地玄黄  ABC xyz  0123456789', margin * 3, top + margin + Math.max(18, width / 15))
  context.font = `bold ${Math.max(11, Math.floor(width / 22))}px sans-serif`
  context.fillText('12:34  Aa  #&%  1px', margin * 3, top + margin + Math.max(36, width / 8.5))

  const patternTop = Math.max(top + Math.round(height * .36), bottom - Math.round(height * .13))
  context.lineWidth = 1
  for (let x = margin * 2; x < width * .52; x += Math.max(2, Math.round(width / 90))) {
    context.beginPath(); context.moveTo(x, patternTop); context.lineTo(x, bottom); context.stroke()
  }
  const cell = Math.max(3, Math.round(Math.min(width, height) / 35))
  for (let y = patternTop; y < bottom; y += cell) for (let x = width * .57; x < width - margin * 2; x += cell) {
    if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) context.fillRect(x, y, cell, cell)
  }
  context.lineWidth = Math.max(1, Math.round(Math.min(width, height) / 150))
  context.beginPath()
  context.moveTo(width / 2, top); context.lineTo(width / 2, bottom)
  context.moveTo(margin, height / 2); context.lineTo(width - margin, height / 2)
  context.stroke()
  context.font = `bold ${Math.max(9, Math.floor(width / 34))}px sans-serif`
  context.fillText('TL', margin * 2, bottom + margin)
  context.fillText('TR', width - margin * 6, bottom + margin)
  context.fillText('BL', margin * 2, height - margin * 5)
  context.fillText('BR', width - margin * 6, height - margin * 5)
  return canvas
}

export function renderScreenPattern(kind: ScreenTestKind, width: number, height: number, color: number,
  factory: CanvasFactory = () => document.createElement('canvas')) {
  if (kind === 'comprehensive') return comprehensiveCanvas(width, height, color, factory)
  if (kind === 'palette') return paletteCanvas(width, height, color, factory)
  if (kind === 'font') return fontCanvas(width, height, factory)
  if (kind === 'bounds') return boundsCanvas(width, height, factory)
  return gridCanvas(width, height, factory)
}
