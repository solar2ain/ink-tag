import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Bold, AlignLeft, AlignCenter, AlignRight, Undo2, Redo2 } from 'lucide-react'
import { documentPageMode, gridWidget, kindOf, effectiveCellStyle, type EditorCore, type RichText, type Style, type TextRun } from '../../../../packages/inktag-editor-core/src/index'
import { editText, formatText, templateText, tokenRange, type TextRange } from '../../../../packages/inktag-editor-core/src/textEditing'
import { deviceGuiFontOptions } from '../../device-gui/model'
import { VariablePicker } from './VariablePicker'
import { applyTextPreset, selectedTextPreset } from './textPresetState'
import { clearTextRasterCache, nativeFontSize } from './richTextRenderer'
import { creationPixelFont, loadCreationFont } from '../../data/creationFonts'
import { ensureBundledFont, bundledFontKey } from '../../data/bundledFonts'
import { CreationFontOptions, CreationFontSize, creationFontValue } from './CreationFontFields'
import { inkColor, inksFor } from './palette'
import presets from './textPresets.json'
import { gridAppearanceStyles } from './gridAppearance'
import { textLineHeight } from '../../../../packages/inktag-editor-core/src/richText'
import { layoutRuledNote } from './ruledNote'
import { emojiFallbackRuns } from './textLines'

type SelectedText = TextRange & {key:string}
const Context=createContext<{range:SelectedText|null;setRange:(range:SelectedText)=>void;active:{current:HTMLElement|null}}|null>(null)
export function RichTextSelectionProvider({children}:{children:ReactNode}) {
  const [range,setRange]=useState<SelectedText|null>(null),active=useRef<HTMLElement|null>(null)
  return <Context.Provider value={{range,setRange,active}}>{children}</Context.Provider>
}
function domRange(root:HTMLElement):TextRange|undefined {
  const selection=window.getSelection()
  if(!selection?.rangeCount)return
  const range=selection.getRangeAt(0)
  if(!root.contains(range.startContainer)||!root.contains(range.endContainer))return
  const prefix=range.cloneRange();prefix.selectNodeContents(root);prefix.setEnd(range.startContainer,range.startOffset)
  return {start:prefix.toString().length,end:prefix.toString().length+range.toString().length}
}
function restoreRange(root:HTMLElement,selected:TextRange) {
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes:Text[]=[]
  let node;while((node=walker.nextNode()))nodes.push(node as Text)
  if(!nodes.length){root.append(document.createTextNode(''));nodes.push(root.firstChild as Text)}
  const point=(position:number):[Node,number]=>{
    let offset=0
    for(const text of nodes){if(position<=offset+text.length)return [text,Math.max(0,position-offset)];offset+=text.length}
    const last=nodes[nodes.length-1];return [last,last.length]
  }
  const range=document.createRange();range.setStart(...point(selected.start));range.setEnd(...point(selected.end))
  const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range)
}

export function RichTextEditor({core,act,canvas=false,part='all',close,actions,zoom=1}:{
  core:EditorCore;act:(fn:()=>unknown)=>void;canvas?:boolean;part?:'all'|'format'|'input';close?:()=>void;actions?:ReactNode;zoom?:number
}) {
  const session=useContext(Context)!,root=useRef<HTMLDivElement>(null),composing=useRef(false),focused=useRef(false)
  const mode=documentPageMode(core.doc), dynamic=mode==='dynamic'
  const fontRequest=useRef(0),[pendingFont,setPendingFont]=useState<string|null>(null)
  useLayoutEffect(()=>()=>{fontRequest.current++},[])
  const w=core.selected!,s=core.selection!
  const wholeGrid = part === 'format' && !core.multiple && gridWidget(w) && s.row === undefined && !s.cells
  const wholeTable = wholeGrid && kindOf(w) === 'table'
  const batch = part === 'format' && (wholeGrid || Boolean(s.cells))
  const first = batch ? core.gridCells[0] : s
  const row = first?.row ?? 0, col = first?.col ?? 0, cell = w.cells[row][col]
  const ruled = w.noteRows !== undefined
  const content:RichText=cell.richText??{runs:[{text:cell.text}],padding:ruled ? 4 : 0,verticalAlign:ruled ? 'top' : 'middle'}
  const text=templateText(content.runs),key=`${w.id}:${row}:${col}`
  const range=part!=='format'&&session.range?.key===key?session.range:{start:0,end:0}
  const base=effectiveCellStyle(w,row,col)
  const canvasText = canvas && part === 'input'
  const note = canvasText && ruled ? layoutRuledNote(w) : undefined
  const lineHeight = canvasText ? `${(note?.pitch ?? textLineHeight(content, base)) * zoom}px` : undefined
  const background=base.background
  let at=0
  const current=content.runs.find(run=>{at+=run.text.length;return at>range.start})||content.runs[0]
  const styles = batch ? gridAppearanceStyles(core) : []
  const style = styles[0] ?? {...base,...current?.style}
  const mixed = (key: keyof Style) => styles.some(other => other[key] !== style[key])
  const fontMixed = mixed('fontFamily') || mixed('fontId')
  const capture=()=>{const value=root.current&&domRange(root.current);if(value){session.active.current=root.current;session.setRange({...value,key})}}
  const patchCellStyle=(patch:Partial<Style>)=>act(()=>batch ? core.updateGridStyle(patch) : core.change(()=>{
    cell.style={...cell.style,...patch}
  }))
  const write=(next:RichText)=>act(()=>core.change(()=>{
    cell.richText=next;cell.text=templateText(next.runs)
  }))
  const sync=()=>{
    if(composing.current||!root.current)return
    capture()
    const next=(root.current.textContent||'').slice(0,10000)
    if(next!==text)write({...content,runs:editText(content.runs,next)})
  }
  useLayoutEffect(()=>{
    if(composing.current||!root.current)return
    const host=root.current,active=session.active.current===host&&document.activeElement===host
    const selected=active?domRange(host):undefined
    const displayRuns = canvas && mode === 'static' ? content.runs.flatMap(emojiFallbackRuns) : content.runs
    host.replaceChildren(...displayRuns.map(run=>{
      const span=document.createElement('span'),local={...base,...run.style}
      span.textContent=run.text
      if (!canvas) return span
      span.style.color=local.color
      span.style.fontFamily=run.fontId||(!run.style?.fontFamily&&local.fontId)?'sans-serif':local.fontFamily||'sans-serif'
      span.style.fontSize=`${local.fontSize * zoom}px`;span.style.fontWeight=local.bold?'700':'400'
      if(run.gap)span.style.marginLeft=`${run.gap * zoom}px`
      if(run.text.includes('{{'))span.className='editable-variable'
      if(local.color==='#ffffff')span.style.background='#59636a'
      return span
    }))
    // Keep a caret position after a trailing newline without adding another character to the document.
    if (text.endsWith('\n')) host.append(document.createElement('br'))
    if(active)restoreRange(host,selected||range)
    if(part==='input'&&!focused.current){
      focused.current=true
      host.focus({preventScroll:true})
      restoreRange(host,{start:text.length,end:text.length})
    }
  },[JSON.stringify(content),JSON.stringify(base),part,zoom,mode])
  const change=(fn:(run:TextRun)=>TextRun,focusEditor=true)=>{
    if (batch) {
      patchCellStyle(fn({text}).style ?? {})
      return
    }
    if(part==='format'&&!cell.richText){
      const run=fn({text,fontId:base.fontId})
      patchCellStyle({...run.style,fontId:run.fontId})
      return
    }
    const selected=tokenRange(text,range.start===range.end?{start:0,end:text.length}:range)
    const host=session.active.current?.isConnected?session.active.current:root.current
    // Keep the selection live when a toolbar takes focus (especially native selects).
    if(part!=='format'&&focusEditor&&host?.isConnected){host.focus();restoreRange(host,selected)}
    session.setRange({...selected,key})
    write({...content,runs:formatText(content.runs,range,fn)})
  }
  const applyFont=(value:string)=>{
    const device=deviceGuiFontOptions.find(f=>f.id===value)
    if (batch) {
      patchCellStyle({fontId:device?.id,fontFamily:device ? undefined : value})
      return
    }
    change(run=>({...run,fontId:device?.id,scale:undefined,
      style:{...run.style,fontFamily:device?undefined:value,fontId:undefined}}),false)
  }
  const latestFont=useRef(applyFont)
  latestFont.current=applyFont
  const chooseFont=async(value:string)=>{
    const request=++fontRequest.current
    const pixel=mode==='static'&&creationPixelFont(value)
    const load=pixel?loadCreationFont(pixel.asset):bundledFontKey(value)?ensureBundledFont(value):null
    setPendingFont(load?value:null)
    if(!load){applyFont(value);return}
    try {
      await load
      if(request!==fontRequest.current||core.selected?.cells[row]?.[col]!==cell || (batch && core.selection !== s))return
      clearTextRasterCache()
      latestFont.current(value)
    } catch(error) {
      if(request===fontRequest.current)act(()=>error instanceof Error?error.message:String(error))
    } finally {
      if(request===fontRequest.current)setPendingFont(null)
    }
  }
  const insert=(value:string)=>{
    const host=session.active.current?.isConnected?session.active.current:root.current!
    const selected=domRange(host)||range
    host.focus();restoreRange(host,selected)
    const selection=window.getSelection(),r=selection?.getRangeAt(0)
    if(!r)return
    r.deleteContents();const node=document.createTextNode(value);r.insertNode(node);r.setStartAfter(node);r.collapse(true)
    selection!.removeAllRanges();selection!.addRange(r)
    // The active editor can be the canvas instance; use its DOM, not the sidebar DOM.
    const next=(host.textContent||'').slice(0,10000)
    session.active.current=host;session.setRange({...domRange(host)!,key})
    write({...content,runs:editText(content.runs,next)})
  }
  // Soft keyboards and dictation can insert paragraphs without a keydown or paste event.
  useLayoutEffect(() => {
    const editor = root.current
    if (!editor) return
    const beforeInput = (event: InputEvent) => {
      if (event.isComposing || !event.cancelable) return
      const paragraph = event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak'
      const multiline = event.inputType === 'insertText' && event.data && /[\r\n]/.test(event.data)
      if (paragraph || multiline) {
        event.preventDefault()
        capture()
        insert(paragraph ? '\n' : event.data!.replace(/\r\n?/g, '\n'))
      } else if (event.inputType.startsWith('format')) event.preventDefault()
    }
    editor.addEventListener('beforeinput', beforeInput)
    return () => editor.removeEventListener('beforeinput', beforeInput)
  })
  const history=(redo:boolean)=>act(()=>redo?core.redo():core.undo())
  const font = batch ? style.fontId || style.fontFamily || 'sans-serif'
    : current?.fontId || current?.style?.fontFamily || base.fontId || base.fontFamily || 'sans-serif'
  return <div className={`simple-rich-editor ${canvas?'on-canvas-editor':''}${part==='input'?' inline-rich-editor':''}`}>
    {part!=='input'&&<>
    {!canvas&&dynamic&&<div className="rich-preset-row"><select aria-label="文字预置" value={selectedTextPreset(content,base)} onChange={e=>{
      if(e.target.value){session.setRange({key,start:0,end:0});act(()=>applyTextPreset(core,e.target.value))}
    }}><option value="" disabled>自定义</option>{presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
    <div className="rich-format-row" role="toolbar" aria-label="文字格式">
      <select aria-label="选中文字字体" aria-busy={Boolean(pendingFont)} value={pendingFont ?? (fontMixed ? '' : creationFontValue(font, mode))}
        onChange={e=>void chooseFont(e.target.value)}><CreationFontOptions mode={mode} pending={pendingFont ?? undefined} placeholder={fontMixed ? '混合' : undefined}/></select>
      <CreationFontSize label="选中文字字号" family={fontMixed ? undefined : font} mode={mode} value={style.fontSize} mixed={mixed('fontSize')} onChange={size=>change(run=>{const id=run.fontId||(run.style?.fontFamily?undefined:base.fontId);return {...run,scale:id?Math.round(size/nativeFontSize(id)*256):undefined,style:{...run.style,fontSize:size}}},false)}/>
      <button aria-label="加粗文字" title="加粗（Ctrl / ⌘ B）" aria-pressed={mixed('bold') ? 'mixed' : Boolean(style.bold)} onMouseDown={e=>e.preventDefault()} onClick={()=>change(run=>({...run,style:{...run.style,bold:mixed('bold') || !style.bold}}))}><Bold size={15}/></button>
    </div>
    {part!=='format'&&<div className="rich-color-row"><div role="group" aria-label="文字选区颜色">{inksFor(core.doc.colorMode).map(ink=><button key={ink.color} title={ink.name} aria-label={`文字颜色 · ${ink.name}`} aria-pressed={style.color===ink.color} onMouseDown={e=>e.preventDefault()} onClick={()=>change(run=>({...run,style:{...run.style,color:ink.color}}))}><i style={{background:ink.color}}/></button>)}</div>
      <span className="rich-scope">{range.start!==range.end?'已选文字':'全部文字'}</span>
      {canvas&&part==='all'&&<><button title="撤销" aria-label="撤销文字编辑" disabled={!core.canUndo} onMouseDown={e=>e.preventDefault()} onClick={()=>history(false)}><Undo2 size={13}/></button>
      <button title="重做" aria-label="重做文字编辑" disabled={!core.canRedo} onMouseDown={e=>e.preventDefault()} onClick={()=>history(true)}><Redo2 size={13}/></button></>}
    </div>}
    {part==='format'&&<div className="canvas-format-colors">
      <label>文字<select aria-label="文字颜色" value={mixed('color') ? '' : inkColor(style.color,core.doc.colorMode)}
        onChange={e=>{const color=e.target.value;change(run=>({...run,style:{...run.style,color}}),false)}}>
        {mixed('color') && <option disabled value="">混合</option>}
        {inksFor(core.doc.colorMode).map(ink=><option key={ink.color} value={ink.color}>{ink.name}</option>)}
      </select></label>
      <label>背景<select aria-label={wholeTable ? '整表背景' : '背景填充'} value={wholeTable ? inkColor(w.style.background ?? '#ffffff', core.doc.colorMode)
        : mixed('background') ? '' : inkColor(batch ? style.background ?? background : background,core.doc.colorMode)}
        onChange={e=>{const background=e.target.value; if (wholeTable) act(()=>core.updateStyle({background})); else patchCellStyle({background})}}>
        {!wholeTable && mixed('background') && <option disabled value="">混合</option>}
        {!wholeTable && <option value="transparent">透明</option>}
        {inksFor(core.doc.colorMode).map(ink=><option key={ink.color} value={ink.color}>{ink.name}</option>)}
      </select></label>
    </div>}
    </>}
    {part!=='format'&&<>
    {part!=='input'&&(dynamic ? <VariablePicker insert={insert}/> : <div className="text-content-heading"><span>内容</span></div>)}
    <div ref={root} contentEditable suppressContentEditableWarning role="textbox" aria-label={canvas?'画布文字编辑':'富文本内容'} aria-multiline="true" spellCheck={false} className={`rich-editable${canvasText ? ' canvas-rich-text' : ''}`}
      style={canvasText ? {
        whiteSpace: (content.wrap ?? ruled) ? 'pre-wrap' : 'pre',
        textDecoration: content.underline ? 'underline' : undefined,
        backgroundImage: ruled ? 'linear-gradient(transparent calc(100% - 1px), #c9cecb 0)' : undefined,
        backgroundSize: ruled ? `100% ${lineHeight}` : undefined,
        backgroundOrigin: 'content-box',
        backgroundAttachment: 'local',
        textAlign: base.align ?? 'left',
        paddingInline: (note?.inset ?? content.padding ?? 0) * zoom,
        lineHeight,
      } : undefined}
      onFocus={capture} onSelect={capture} onMouseUp={capture} onKeyUp={capture} onInput={sync} onBlur={part==='input'?close:undefined}
      onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false;sync()}}
      onPaste={event => {
        event.preventDefault()
        const value = event.clipboardData.getData('text/plain')
        if (!value) return
        capture()
        insert(value.replace(/\r\n?/g, '\n'))
      }}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();capture();const text=e.dataTransfer.getData('text/plain');if(text)insert(text)}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return
        if(canvas&&e.key==='Escape'){e.preventDefault();e.stopPropagation();if(close)close();else act(()=>core.select(w.id));return}
        const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase()
        if(mod&&['z','y','b','i','u'].includes(k)){e.preventDefault();capture();if(k==='z'||k==='y')history(k==='y'||e.shiftKey);else if(k==='b')change(run=>({...run,style:{...run.style,bold:!style.bold}}))}
        if(e.key==='Enter'){e.preventDefault();capture();insert('\n')}
      }}/>
    </>}
    {(part==='format'||!canvas)&&<div className="rich-align-row">{part!=='format'&&<small>段落对齐</small>}<div role="group" aria-label="段落对齐">{([['left',AlignLeft,'左对齐'],['center',AlignCenter,'居中'],['right',AlignRight,'右对齐']] as const).map(([align,Icon,label])=><button key={align} aria-label={label} title={label} aria-pressed={!mixed('align') && ((batch ? style.align : base.align) || 'left')===align} onClick={()=>patchCellStyle({align})}><Icon size={13}/></button>)}</div>{actions}</div>}
  </div>
}
