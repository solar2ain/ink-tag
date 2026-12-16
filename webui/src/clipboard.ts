export function canvasClipboard(event: ClipboardEvent) {
  if (event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return
  const target = event.target instanceof Element ? event.target : document.activeElement
  if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="dialog"], dialog')) return
  return event.clipboardData
}

export function clipboardImage(data: DataTransfer) {
  const image = Array.from(data.files ?? []).find(file => file.type.startsWith('image/'))
  if (image) return image
  return Array.from(data.items ?? []).find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
}
