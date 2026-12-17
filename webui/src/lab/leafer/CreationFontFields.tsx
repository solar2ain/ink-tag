import { creationPixelFont, creationPixelFonts, maxCreationFontSize, pixelFontSize, pixelFontSizes } from '../../data/creationFonts'
import { fontOptions, systemFontOptions } from '../../data/fonts'
import { calligraphyFamily, displayFonts } from '../../data/bundledFontMetadata'
import { deviceGuiFontOptions } from '../../device-gui/model'
import { LiveNumberInput } from './LiveNumberInput'
import type { PageMode } from '../../../../packages/inktag-editor-core/src/index'

export function CreationFontOptions({ mode, pending, placeholder = '选择字体' }: { mode: PageMode; pending?: string; placeholder?: string }) {
  const fontLabel = (label: string, value: string) => pending === value ? `${label}（加载中…）` : label
  return <>
    <option value="" disabled>{placeholder}</option>
    {mode === 'static' && <optgroup label="墨水屏点阵">
      {creationPixelFonts.map(font => <option key={font.family} value={font.family}>{fontLabel(font.label, font.family)}</option>)}
    </optgroup>}
    {mode !== 'host-dynamic' && <optgroup label="设备字库">
      {deviceGuiFontOptions.map(font => <option key={font.id} value={font.id}>{font.shortLabel}</option>)}
    </optgroup>}
    {mode === 'static' && <optgroup label="手写与装饰">
      {displayFonts.map(font => <option key={font.asset} value={font.family}>{fontLabel(font.label, font.family)}</option>)}
    </optgroup>}
    {mode === 'static' && <optgroup label="系统字体">
      {systemFontOptions.map(font => <option key={font.label} value={font.family}>{font.label}</option>)}
    </optgroup>}
    <optgroup label="大字与标题">
      {fontOptions.map(font => (
        <option key={font.id} value={font.family}>{fontLabel(font.label, font.family)}</option>
      ))}
    </optgroup>
  </>
}

export function creationFontValue(value: string, mode: PageMode) {
  if (value === 'Ma Shan Zheng') return calligraphyFamily
  const pixel = mode === 'static' ? creationPixelFont(value) : undefined
  if (mode === 'static' && displayFonts.some(font => font.family === value)) return value
  if (mode === 'static' && systemFontOptions.some(font => font.family === value)) return value
  if (pixel) return pixel.family
  if (mode !== 'host-dynamic' && deviceGuiFontOptions.some(font => font.id === value)) return value
  return fontOptions.some(font => font.family === value) ? value : ''
}

export function CreationFontSize({ family, mode, value, label, mixed=false, onChange }: {
  family?: string; mode: PageMode; value: number; label: string; mixed?: boolean; onChange: (value: number) => void
}) {
  const font = mode === 'static' && creationPixelFont(family)
  if (!font) return <LiveNumberInput value={mixed ? undefined : value} max={maxCreationFontSize} onChange={onChange} label={label}/>
  const sizes = pixelFontSizes(font)
  return <select className="pixel-font-size" aria-label={label} value={mixed ? '' : value > maxCreationFontSize ? value : pixelFontSize(font, value)} onChange={event => onChange(Number(event.target.value))}>
    {mixed && <option disabled value="">混合</option>}
    {value > maxCreationFontSize && <option disabled value={value}>{value}</option>}
    {sizes.map(size => <option key={size} value={size}>{size}{font.sizes.some(native => native === size) ? ' · 原生' : ''}</option>)}
  </select>
}
