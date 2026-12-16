export const shapes = ['rectangle','ellipse','triangle','star','heart','diamond','hexagon','pentagon','arrow'] as const
export type Shape = typeof shapes[number]
export type Decoration = { shape: Shape; radius?: number; borderWidth?: number }

function roundPoints(cx:number, cy:number, rx:number, ry:number, from:number, sweep:number, steps:number) {
  return Array.from({length:steps+1}, (_,i) => {
    const angle = from + sweep*i/steps
    return [cx+Math.cos(angle)*rx, cy+Math.sin(angle)*ry]
  })
}

function outline(shape: Shape, w: number, h: number, radius: number) {
  if (shape === 'ellipse') return roundPoints(w/2,h/2,w/2,h/2,0,Math.PI*2,96)
  if (shape === 'rectangle') {
    const r = Math.min(w/2,h/2,radius)
    if (!r) return [[0,0],[w,0],[w,h],[0,h]]
    return [[w-r,r,-Math.PI/2],[w-r,h-r,0],[r,h-r,Math.PI/2],[r,r,Math.PI]]
      .flatMap(([x,y,start])=>roundPoints(x,y,r,r,start,Math.PI/2,16))
  }
  const polygons = {
    triangle:[[.5,0],[1,1],[0,1]], diamond:[[.5,0],[1,.5],[.5,1],[0,.5]],
    heart:[[.5,.21],[.41,.08],[.28,.03],[.17,.03],[.08,.09],[.02,.19],[0,.31],[.03,.44],[.10,.57],[.23,.72],[.50,.98],[.77,.72],[.90,.57],[.97,.44],[1,.31],[.98,.19],[.92,.09],[.83,.03],[.72,.03],[.59,.08]],
    hexagon:[[.25,0],[.75,0],[1,.5],[.75,1],[.25,1],[0,.5]],
    pentagon:[[.5,0],[1,.38],[.81,1],[.19,1],[0,.38]],
    arrow:[[0,.29],[.58,.29],[.58,0],[1,.5],[.58,1],[.58,.71],[0,.71]],
    star:Array.from({length:10},(_,i)=>{
      const a = i*Math.PI/5-Math.PI/2, r = i%2 ? .22 : .5
      return [.5+Math.cos(a)*r,.5+Math.sin(a)*r]
    }),
  }
  return polygons[shape].map(([x,y])=>[x*w,y*h])
}

export function decorationPath(decoration:Decoration,width:number,height:number) {
  return outline(decoration.shape,width,height,decoration.radius ?? 0)
    .map(([x,y],i)=>`${i?'L':'M'} ${x} ${y}`).join(' ')+' Z'
}

type Span = [number, number]
function rowSpans(points:number[][], y:number, offset:number):Span[] {
  const xs:number[] = []
  for (let i=0,j=points.length-1;i<points.length;j=i++) {
    const [x1,y1]=points[j], [x2,y2]=points[i]
    if ((y1>y)!==(y2>y)) xs.push(x1+(y-y1)*(x2-x1)/(y2-y1))
  }
  xs.sort((a,b)=>a-b)
  const spans:Span[] = []
  for (let i=0;i+1<xs.length;i+=2) {
    const start = Math.ceil(xs[i]+offset-.5), end = Math.ceil(xs[i+1]+offset-.5)
    if (end>start) spans.push([start,end])
  }
  return spans
}

export function decorationRuns(decoration:Decoration, width:number, height:number) {
  const w=Math.round(width), h=Math.round(height)
  const border=Math.min(Math.floor(Math.min(w,h)/2),decoration.borderWidth ?? 0)
  const outer=outline(decoration.shape,w,h,decoration.radius ?? 0)
  const rows=Array.from({length:h},(_,y)=>rowSpans(outer,y+.5,0))
  const insets=Array.from({length:2*border+1},(_,i)=>Math.floor(Math.sqrt(border*border-(i-border)**2)))
  const runs:{x:number;y:number;width:number;border:boolean}[] = []
  const add=(start:number,end:number,y:number,edge:boolean)=>{
    if (end>start) runs.push({x:start,y,width:end-start,border:edge})
  }
  for (let y=0;y<h;y++) {
    const paint=rows[y]
    // A border pixel is within the requested distance of a pixel outside the outline.
    let fill=paint
    for (let i=0;border && i<insets.length && fill.length;i++) {
      const neighbor=rows[y+i-border] ?? []
      const inset=insets[i]
      fill=fill.flatMap(([a,b])=>neighbor.flatMap(([left,right])=>{
        const start=Math.max(a,left+inset), end=Math.min(b,right-inset)
        return end>start ? [[start,end] as Span] : []
      }))
    }
    for (const [start,end] of paint) {
      let cursor=start
      for (const [a,b] of fill) {
        const left=Math.max(start,a), right=Math.min(end,b)
        if(right<=left) continue
        add(cursor,left,y,true)
        add(left,right,y,false)
        cursor=right
      }
      add(cursor,end,y,true)
    }
  }
  return runs
}

/** The content rectangle lies inside the outline and its border, even at the corners. */
export function textDecorationFrame(decoration:Decoration | undefined,width:number,height:number) {
  width=Math.round(width)
  height=Math.round(height)
  const border=decoration?.borderWidth ?? 0
  const round=decoration?.shape==='rectangle' ? Math.min(decoration.radius ?? 0,width/2,height/2) : 0
  const inset=(size:number)=>Math.ceil(border + (decoration?.shape==='ellipse' ? size*.147 : round*.294))
  const x=decoration ? Math.min(Math.ceil(width/2),inset(width)+1) : 0
  const y=decoration ? Math.min(Math.ceil(height/2),inset(height)+1) : 0
  return {x,y,width:Math.max(0,width-2*x),height:Math.max(0,height-2*y)}
}
