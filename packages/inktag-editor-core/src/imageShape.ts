export const imageShapes = ['rect', 'rounded', 'ellipse', 'diamond', 'diagonal-left', 'diagonal-right'] as const
export type ImageShape = typeof imageShapes[number]

export function imageCornerRadius(width: number, height: number) {
  return Math.min(width, height) / 8
}

export function imagePolygon(shape: ImageShape) {
  if (shape === 'diamond') return [[.5, 0], [1, .5], [.5, 1], [0, .5]]
  if (shape === 'diagonal-left') return [[0, 0], [.62, 0], [.34, 1], [0, 1]]
  if (shape === 'diagonal-right') return [[.66, 0], [1, 0], [1, 1], [.38, 1]]
}

export function imageShapeContains(shape: ImageShape, width: number, height: number, x: number, y: number) {
  if (shape === 'rect') return true
  if (shape === 'ellipse') return ((2 * x / width - 1) ** 2 + (2 * y / height - 1) ** 2) <= 1
  if (shape === 'rounded') {
    const r = imageCornerRadius(width, height)
    const dx = Math.max(r - x, x - (width - r), 0), dy = Math.max(r - y, y - (height - r), 0)
    return dx ** 2 + dy ** 2 <= r ** 2
  }
  const polygon = imagePolygon(shape)!
  return polygon.every(([ax, ay], index) => {
    const [bx, by] = polygon[(index + 1) % polygon.length]
    return (bx - ax) * (y / height - ay) >= (by - ay) * (x / width - ax)
  })
}
