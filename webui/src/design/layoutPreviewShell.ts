/**
 * One HTML shell for every layout revision. Revision-specific behavior belongs
 * in the renderer/model, never in copied v0/v1 markup.
 */
export function mountLayoutPreviewShell() {
  const host = document.querySelector<HTMLDivElement>('#layout-preview-shell')
  if (!host) throw new Error('Missing #layout-preview-shell')
  host.innerHTML = `
    <div id="layout-preview"></div>
    <dialog id="screen-dialog" aria-labelledby="screen-dialog-title">
      <form method="dialog" class="screen-dialog-toolbar">
        <div>
          <span class="eyebrow">1:1 像素预览</span>
          <strong id="screen-dialog-title"></strong>
        </div>
        <button type="submit" aria-label="关闭预览">关闭</button>
      </form>
      <div id="screen-dialog-content" class="screen-dialog-content"></div>
    </dialog>
  `
}
