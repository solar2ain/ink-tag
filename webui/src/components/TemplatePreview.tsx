import { tintCanvasWhite } from '../image/paper'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { PageTemplate } from '../data/templates'
import { colorModes } from '../lab/leafer/palette'
import previewManifest from '../assets/template-previews/manifest.json'

const previews: Record<string, { file: string; x: number; y: number; width: number; height: number } | undefined> = previewManifest
const atlasUrls = import.meta.glob<string>('../assets/template-previews/*.webp', { eager: true, query: '?url', import: 'default' })
const atlases = new Map<string, Promise<HTMLImageElement>>()

function loadAtlas(file: string) {
  let pending = atlases.get(file)
  if (!pending) {
    if (atlases.size >= 4) atlases.delete(atlases.keys().next().value!)
    pending = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('模板缩略图加载失败'))
      image.src = atlasUrls[`../assets/template-previews/${file}`]
    })
    atlases.set(file, pending)
    void pending.catch(() => { if (atlases.get(file) === pending) atlases.delete(file) })
  }
  return pending
}

export function fitTemplatePreview(naturalWidth: number, naturalHeight: number, availableWidth: number, availableHeight: number) {
  const scale = Math.min(1, availableWidth / naturalWidth, availableHeight / naturalHeight)
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
    scale,
  }
}

export function TemplatePreview({ template, compact = false, screenColor }: { template: PageTemplate; compact?: boolean; screenColor?: number }) {
  const { width, height } = template
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const initialBounds = compact ? { width: 156, height: 108 } : { width: 300, height: 256 }
  const [displaySize, setDisplaySize] = useState(() => fitTemplatePreview(width, height, initialBounds.width, initialBounds.height))
  const color = colorModes.find(mode => mode.value === screenColor)?.value

  useEffect(() => {
    const element = host.current
    if (!element) return
    const update = () => {
      const next = fitTemplatePreview(width, height, Math.max(1, element.clientWidth - 24), Math.max(1, element.clientHeight - 24))
      setDisplaySize((current) => current.width === next.width && current.height === next.height ? current : next)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [height, width])

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let cancelled = false
    let observer: IntersectionObserver | undefined
    delete element.dataset.previewReady
    element.getContext('2d')?.clearRect(0, 0, element.width, element.height)
    const renderLive = async () => {
      const { renderTemplatePreview } = await import('../lab/leafer/scenePreview')
      if (cancelled) return
      const bitmap = await createImageBitmap(await renderTemplatePreview(template.id, width, height, color))
      if (!cancelled) {
        element.width = width; element.height = height
        element.getContext('2d')!.drawImage(bitmap, 0, 0)
        tintCanvasWhite(element)
        element.dataset.previewReady = 'live'
      }
      bitmap.close()
    }
    const renderWhenVisible = () => {
      if (cancelled) return
      const render = () => void renderLive().catch(error => { if (!cancelled) console.error('模板预览生成失败', error) })
      if (!host.current || typeof IntersectionObserver === 'undefined') { render(); return }
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || cancelled) return
        observer?.disconnect()
        render()
      }, { rootMargin: '128px' })
      observer.observe(host.current)
    }
    const region = previews[`${template.id}:${color ?? 2}`]
    if (region) {
      const { file, x, y, width: w, height: h } = region
      void loadAtlas(file).then(image => {
        if (cancelled) return
        element.width = w; element.height = h
        element.getContext('2d')!.drawImage(image, x, y, w, h, 0, 0, w, h)
        tintCanvasWhite(element)
        element.dataset.previewReady = 'baked'
      }).catch(renderWhenVisible)
    } else renderWhenVisible()
    return () => { cancelled = true; observer?.disconnect() }
  }, [color, height, template.id, width])

  return <div
    ref={host}
    className={`template-preview ${template.layout} ${compact ? 'compact' : ''}`}
    style={{ '--accent': template.accent } as CSSProperties}
  >
    <div className="template-preview-media" style={{ width: displaySize.width, height: displaySize.height }}>
      <canvas
        ref={canvas}
        className="template-preview-canvas scene-template-preview-canvas"
        role="img"
        aria-label={`${template.name} ${template.width}×${template.height} 模板预览`}
      />
    </div>
  </div>
}
