import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from '../preferences'

export function ImageSlider({ label, name = label, value, display, min, max, step, buttonStep = step, disabled, onChange }: {
  label: string; name?: string; value: number; display: string; min: number; max: number; step: number
  buttonStep?: number; disabled?: boolean; onChange: (value: number) => void
}) {
  const t = useTranslation()
  const id = useId()
  const adjust = (change: number) => onChange(Number(Math.min(max, Math.max(min, value + change)).toFixed(2)))

  return (
    <div className="image-slider">
      <label htmlFor={id}>{t(label)}<output htmlFor={id}>{display}</output></label>
      <div className="image-slider-track">
        <button type="button" className="icon-button" aria-label={t(`减小${name}`)} disabled={disabled || value <= min} onClick={() => adjust(-buttonStep)}><Minus /></button>
        <input id={id} type="range" aria-label={t(name)} min={min} max={max} step={step} value={value} disabled={disabled} onChange={event => onChange(Number(event.target.value))} />
        <button type="button" className="icon-button" aria-label={t(`增大${name}`)} disabled={disabled || value >= max} onClick={() => adjust(buttonStep)}><Plus /></button>
      </div>
    </div>
  )
}
