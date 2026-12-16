import { imageCornerRadius, imagePolygon, type ImageShape } from '../../../../packages/inktag-editor-core/src/imageShape'

export function imageShapePath(shape: ImageShape, width: number, height: number) {
  if (shape === 'ellipse') {
    const x = width / 2, y = height / 2
    return `M 0 ${y} A ${x} ${y} 0 1 0 ${width} ${y} A ${x} ${y} 0 1 0 0 ${y} Z`
  }
  if (shape === 'rounded') {
    const r = imageCornerRadius(width, height)
    return `M ${r} 0 H ${width - r} Q ${width} 0 ${width} ${r} V ${height - r} Q ${width} ${height} ${width - r} ${height} H ${r} Q 0 ${height} 0 ${height - r} V ${r} Q 0 0 ${r} 0 Z`
  }
  return (imagePolygon(shape) ?? [[0, 0], [1, 0], [1, 1], [0, 1]])
    .map(([x, y], index) => `${index ? 'L' : 'M'} ${x * width} ${y * height}`).join(' ') + ' Z'
}

export function imagePromptX(shape?: ImageShape) {
  return shape === 'diagonal-left' ? .24 : shape === 'diagonal-right' ? .76 : .5
}
