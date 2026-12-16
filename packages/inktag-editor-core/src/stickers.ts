import { paletteForColor } from '../../inktag-client-core/src/image-processing'
import type { Document } from './index'

// Original pixel artwork shared by the editor and host renderer.
export const stickers = [
  {id:'cat',name:'咪咪猫', rows:[
    '..##........##..','..#W#......#W#..','..#WR#....#RW#..','..#WWW####WWW#..',
    '.#WWWWWWWWWWWW#.','.#WWWWWWWWWWWW#.','#WWW#WWWWWW#WWW#','#WWW#WWWWWW#WWW#',
    '#WRWWWW##WWWWRW#','#WRWW#W#W#WWWRW#','.#WWW#WW#WWWW#..','.#WWWWWWWWWWWW#.',
    '..##WWWWWWWW##..','....########....',
  ]},
  {id:'rabbit',name:'软乎兔', rows:[
    '...###....###...','...#R#....#R#...','...#R#....#R#...','...#R#....#R#...',
    '...#W######W#...','..#WWWWWWWWWW#..','.#WWWWWWWWWWWW#.','#WWW#WWWWWW#WWW#',
    '#WRW#WWWWWW#WRW#','#WRWWWW##WWWWRW#','#WWWW#WWWW#WWWW#','.#WWWW####WWWW#.',
    '..##WWWWWWWW##..','....########....',
  ]},
  {id:'ghost',name:'小幽灵', rows:[
    '.....######.....','...##WWWWWW##...','..#WWWWWWWWWW#..','..#WWWWWWWWWW#..',
    '.#WWW##WW##WWW#.','.#WWW##WW##WWW#.','.#WWWWWWWWWWWW#.','.#WWRWW##WWRWW#.',
    '#WWWWWW##WWWWWW#','#WWWWWWWWWWWWWW#','#WW##WWWWWW##WW#','###..##WW##..###',
    '.......##.......',
  ]},
  {id:'egg',name:'晴天蛋', rows:[
    '.....#####......','...##WWWWW##....','..#WWWWWWWWW#...','.#WWWWWYYWWWW#..',
    '#WWWWWYYYYWWWW#.','#WWWWY#YY#YWWW#.','#WWWWYYYYYYWWWW#','#WWWWY#YY#YWWWW#',
    '#WWWWWY##YWWWWW#','.#WWWWWYYWWWWW#.','..##WWWWWWWW##..','....########....',
  ]},
  {id:'strawberry',name:'像素草莓', rows:[
    '.......#..##....','....#.#G##G#....','....#G#GGGG#....','...##GGGGG##....',
    '..#RR###RRRR#...','.#RRRRRRRRRRR#..','.#RYRRRYRRYRR#..','.#RRRYRRRRRRR#..',
    '..#RRRRRYRRR#...','..#RYRRRRRYR#...','...#RRRYRRR#....','....#RRRRR#.....',
    '.....##R##......','.......#........',
  ]},
  {id:'star',name:'星星眨眼', rows:[
    '.......##.......','.......##.......','......#YY#......','......#YY#......',
    '.#####YYYY#####.','#YYYYYYYYYYYYYY#','.#YYYYYYYYYYYY#.','..#YY#YYY##YY#..',
    '...#Y#YYYYYY#...','...#YYY##YYY#...','..#YYYYYYYYYY#..','..#YYY####YYY#..',
    '..#YY#....#YY#..','...##......##...',
  ]},
  {id:'flower',name:'小花花', rows:[
    '......####......','.....#RRRR#.....','..###RRRRRR###..','.#RRRRY**YRRRR#.',
    '#RRRRY*YY*YRRRR#','#RRRRY*YY*YRRRR#','.#RRRRY**YRRRR#.','..###RRRRRR###..',
    '.....#RRRR#.....','......#GG#......','...##..#G#..##..','..#GG###G###GG#.',
    '...#####G#####..','......###.......',
  ]},
  {id:'rocket',name:'小火箭', rows:[
    '.......##.......','......#RR#......','.....#RRRR#.....','.....#WWWW#.....',
    '....#WWBBWW#....','....#WBBBBW#....','....#WWBBWW#....','....#WWWWWW#....',
    '...#R#WWWW#R#...','..#RR#WWWW#RR#..','..###R####R###..','.....#YYYY#.....',
    '......#YY#......','.......##.......',
  ]},
  {id:'cloud',name:'雨后彩云', rows:[
    '.....####.......','....#WWWW#......','...#WWWWWW#.....','.##WWWWWWWW##...','#WWWWWWWWWWWW##.',
    '#WWWWWWWWWWWWW#.', '.#############..','..#..#..#..#....','..B..R..Y..G....',
    '.B..R..Y..G.....','....R..Y........',
  ]},
  {id:'mushroom',name:'森林蘑菇', rows:[
    '......####......','....##RRRR##....','...#RRWWRRRR#...','..#RWRRRWWRR#...','.#RRRRRWWRRRR#..',
    '.#RWWRRRRRRRR#..','#RRWWRRRRRWWRRR#','################',
    '.....#WWWW#.....','.....#WWWW#.....','....#WWWWWW#....','....########....',
  ]},
  {id:'letter',name:'爱心信封', rows:[
    '................','..############..','.#WWWWWWWWWWWW#.','.#W#WWWWWWWW#W#.','.#WW#RRRRRR#WW#.',
    '.#WWW#RRRR#WWW#.','.#WWWW#RR#WWWW#.','.#WWW#W##W#WWW#.','.#WW#WWWWWW#WW#.','.#W#WWWWWWWW#W#.',
    '.#WWWWWWWWWWWW#.','..############..',
  ]},
  {id:'coffee',name:'暖暖咖啡', rows:[
    '.....#...#......','....#...#.......','.....#...#......','................',
    '.##########.....','.#YYYYYYYY###...','.#YWYYYYYY#WW#..','.#YWYYYYYY#..#..','.#YYYYYYYY#WW#..',
    '..#YYYYYY####...','...######.......','..##########....','...########.....',
  ]},
  {id:'goldfish',name:'金鱼吐泡', rows:[
    '.............##.','.............##.','....#####.......','...#YYYYY##...#.',
    '..#YY#YYYYY#.#Y#','.#YYY#YYYYYY#YY#','.#YYYYYYYYYY#YY#','..#YYYYYYYY#.#Y#',
    '...#YYYYY##...#.','....#####.......','.......#........',
  ]},
  {id:'mountains',name:'山间日出', rows:[
    '..###...........','.#YYY#....#.....','.#YYY#...#W#....','..###...#WWW#...',
    '.....#.#WWWWW#..','....#W#GG##GGG#.','...#WWW#GGGGGGG#','..#GGGGG#GGGGGG#',
    '.#GGGGGGG#GGGGG#','#GGGGGGGGG#GGGG#','################',
  ]},
  {id:'music',name:'音乐时间', rows:[
    '......#######...','......#BBBBB#...','......#B#####...','......#B#.......','......#B#.......',
    '.....##B#...#...','...##BBB#..###..','..#BBBBB#...#...','..#BBBBB#.......','...#####........',
  ]},
  {id:'bell',name:'叮当铃铛', rows:[
    '.......##.......','......#YY#......','.....#YYYY#.....','....#YWYYYY#....',
    '....#YWYYYY#....','....#YYYYYY#....','...#YYYYYYYY#...','..#YYYYYYYYYY#..','..############..',
    '.......##.......','......#YY#......','.......##.......',
  ]},
] as const

export type StickerId = typeof stickers[number]['id']
const colors:Record<string, readonly [number,number,number]> = {
  '#':[0,0,0], '*':[0,0,0], W:[255,255,255], R:[220,48,38], Y:[235,194,25], G:[19,116,99], B:[44,97,165],
}

export function stickerTiles(id:StickerId,width:number,height:number,mode:Document['colorMode']) {
  const sticker=stickers.find(item=>item.id===id)
  if (!sticker) return []
  const palette=paletteForColor(mode ?? 2)
  const inks:Record<string,string> = {}
  for (const [pixel,rgb] of Object.entries(colors)) {
    const distance=(value:readonly number[])=>rgb.reduce((sum,v,i)=>sum+(v-value[i])**2,0)
    const closest=palette.reduce((best,ink)=>distance(ink.rgb)<distance(best.rgb) ? ink : best)
    const hex=closest.rgb.map(value=>value.toString(16).padStart(2,'0')).join('')
    inks[pixel]=pixel!=='#' && pixel!=='*' && hex==='000000' ? '#ffffff' : '#'+hex
  }
  const size=Math.min(width,height)
  const x=(index:number)=>Math.round((width-size)/2+index*size/16)
  const y=(index:number)=>Math.round((height-size)/2+index*size/16)
  const tiles:{kind:'rect';x:number;y:number;width:number;height:number;color:string}[]=[]
  sticker.rows.forEach((row,index)=>{
    const top=y(index+1), bottom=y(index+2)
    for (let begin=0; begin<Math.min(row.length,16);) {
      const color=inks[row[begin]]
      let end=begin+1
      while(end<Math.min(row.length,16) && inks[row[end]]===color) end++
      const left=x(begin), right=x(end)
      if (color && right>left && bottom>top) tiles.push({kind:'rect',x:left,y:top,width:right-left,height:bottom-top,color})
      begin=end
    }
  })
  return tiles
}
