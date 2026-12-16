import { expect, it } from 'vitest'
import { EditorCore, parseDocument } from '../../../../packages/inktag-editor-core/src/index'
import { stickerTiles, stickers } from '../../../../packages/inktag-editor-core/src/stickers'

it('saves and copies stickers as editable presets without image data',()=>{
  const core=new EditorCore({version:1,width:400,height:300,widgets:[]})
  core.add('sticker')
  const original=core.selected!
  expect(original).toMatchObject({kind:'sticker',stickerId:'cat',width:80,height:80})
  core.setImage('data:image/png;base64,AA==')
  core.fitImage('cover')
  core.copy()
  core.paste()
  const doc=parseDocument(JSON.stringify(core.doc))
  expect(doc.widgets).toHaveLength(2)
  for (const widget of doc.widgets) {
    expect(widget.stickerId).toBe('cat')
    expect(widget.image).toBeUndefined()
    expect(widget.imageFit).toBeUndefined()
  }
})

it('fits every pixel sticker in a square with transparent margins on black-and-white panels',()=>{
  for (const {id} of stickers) {
    const tiles=stickerTiles(id,140,80,1)
    expect(new Set(tiles.map(tile=>tile.color))).toEqual(new Set(['#ffffff','#000000']))
    expect(tiles.every(tile=>tile.x>=30 && tile.x+tile.width<=110 && tile.y>=0 && tile.y+tile.height<=80)).toBe(true)
  }
})
