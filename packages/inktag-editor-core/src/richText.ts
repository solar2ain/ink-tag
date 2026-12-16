import type { RichText, Style, TextRun } from './index'

export type TextMetrics = { advance: number; left: number; top: number; right: number; bottom: number }

export const defaultLineSpacing = 2

export function singleLineHeight(style: Style, runs: readonly TextRun[]) {
  const fontSize = runs.reduce((largest, run) => Math.max(largest, run.style?.fontSize ?? style.fontSize), 0)
  return Math.round(fontSize || style.fontSize)
}
export function textLineHeight(content: RichText, style: Style) {
  const fontSize = singleLineHeight(style, content.runs)
  return content.lineHeight ?? (content.lineGap === undefined ? fontSize * defaultLineSpacing : fontSize + content.lineGap)
}

/** Canvas-engine independent baseline layout. A resize never rescales glyphs. */
export function layoutRichText(content: RichText, style: Style, width: number, height: number,
  measure: (run: TextRun, style: Style) => TextMetrics) {
  type Placed = {run:TextRun;style:Style;metrics:TextMetrics;x:number;y:number}
  const line = () => ({runs:[] as Placed[],cursor:0,left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity})
  const lines=[line()]
  for(const source of content.runs) {
    const chunks=source.text.split('\n')
    chunks.forEach((text,index)=>{
      if(index) lines.push(line())
      const current=lines[lines.length-1],run={...source,text,gap:index?0:source.gap}
      const resolved={...style,...run.style},metrics=measure(run,resolved)
      current.cursor+=run.gap??0
      const x=current.cursor,y=run.baselineShift??0
      current.left=Math.min(current.left,x+metrics.left);current.top=Math.min(current.top,y+metrics.top)
      current.right=Math.max(current.right,x+metrics.right);current.bottom=Math.max(current.bottom,y+metrics.bottom)
      current.cursor+=metrics.advance;current.runs.push({run,style:resolved,metrics,x,y})
    })
  }
  for(const l of lines) {
    if(!l.runs.length)l.left=l.right=l.top=l.bottom=0
    if(lines.length>1&&l.bottom===l.top){l.top=-style.fontSize;l.bottom=0}
  }
  const padding = content.padding ?? 0, contentWidth = Math.max(...lines.map(l=>l.right-l.left))
  // Saved lineGap values are extra pixels. New lineHeight values measure between baselines.
  const lineHeight = content.lineHeight ?? (content.lineGap === undefined ? textLineHeight(content, style) : undefined)
  const underlineSpace = content.underline ? 2 : 0
  let nextTop = 0, minTop = Infinity, maxBottom = -Infinity
  const lineBaselines = lines.map((line, index) => {
    const baseline = lineHeight === undefined ? nextTop - line.top : index * lineHeight
    minTop = Math.min(minTop, baseline + line.top)
    maxBottom = Math.max(maxBottom, baseline + line.bottom + underlineSpace)
    nextTop = baseline + line.bottom + underlineSpace + (content.lineGap ?? 0)
    return baseline
  })
  const contentHeight = maxBottom - minTop
  const align = style.align ?? 'left', vertical = content.verticalAlign ?? 'middle'
  const offset = padding - minTop + Math.max(0, height - padding * 2 - contentHeight) * (vertical === 'bottom' ? 1 : vertical === 'middle' ? .5 : 0)
  const baselines = lineBaselines.map(baseline => Math.floor(baseline + offset))
  const underlines: { x: number; y: number; width: number; color: string }[] = []
  const runs = lines.flatMap((line, index) => {
    const dx = padding - line.left + Math.max(0,width-padding*2-(line.right-line.left))*(align==='right'?1:align==='center'?.5:0)
    const baseline = lineBaselines[index] + offset
    if (content.underline && line.right > line.left) {
      underlines.push({ x: Math.floor(line.left + dx), y: Math.floor(baseline + line.bottom + 1), width: Math.ceil(line.right - line.left), color: line.runs[0].style.color })
    }
    return line.runs.map(run => ({ ...run, x: Math.floor(run.x + dx), y: Math.floor(run.y + baseline) }))
  })
  return { runs, underlines, baselines,
    width: contentWidth + padding * 2, height: contentHeight + padding * 2,
    overflow: contentWidth + padding * 2 > width || contentHeight + padding * 2 > height }
}
