import { createEditionBadgeFrame, editionBadgePlacement } from '../../device-gui/editionBadgeBitmap'
import { imageCanvasSize } from '../../image/orientation'
import type { FirmwareActivation, ScreenConfig } from '../../types'
import { canvasSizeForScreen, type RgbaFrame } from '../../../../packages/inktag-client-core/src/screen'

type BrandState = {
  connection: string
  activation: FirmwareActivation
  brandVisible: boolean | null
  screen?: ScreenConfig | null
  capabilities?: { imageReadingOrientation?: boolean }
}

export function brandPreview(state: BrandState, width: number, height: number, color: number) {
  const connected = state.connection === 'connected'
  const pro = connected && state.activation.phase === 'active' && state.activation.edition === 'advanced'
  if (pro && state.brandVisible === false) return undefined
  const edition = pro ? 'pro' : 'base'
  const screen = connected ? state.screen : null
  const panel = screen ? canvasSizeForScreen(screen) : { width, height }
  const reading = imageCanvasSize(width, height, panel)
  const turned = reading.width !== panel.width
  const placement = editionBadgePlacement(reading.width, reading.height, panel.width, panel.height, edition,
    state.capabilities?.imageReadingOrientation)
  const rotateBadge = placement.rotation !== 0
  const badgeSize = rotateBadge ? panel : reading
  const badge = createEditionBadgeFrame(edition, screen?.color ?? color, badgeSize.width, badgeSize.height)
  // Invert the sender's center translation, including the odd-pixel bias after a quarter turn.
  const x = placement.x - Math.floor((reading.width - width) / 2)
  const bias = turned ? Math.ceil : Math.floor
  const y = placement.y - bias((reading.height - height) / 2)
  if (!rotateBadge) return { ...badge, x, y }
  const pixels = new Uint8Array(badge.pixels.length)
  for (let row = 0; row < badge.height; row++) for (let col = 0; col < badge.width; col++) {
    pixels[(badge.width - 1 - col) * badge.height + row] = badge.pixels[row * badge.width + col]
  }
  return { x, y: y - badge.width, width: badge.height, height: badge.width, pixels }
}

/** Draw after sizing, just as the device overlays its badge on the final frame. */
export function overlayBrandPreview(source: RgbaFrame, state: Parameters<typeof brandPreview>[0], color: number): RgbaFrame {
  const badge=brandPreview(state,source.width,source.height,color)
  if(!badge)return source
  const data=new Uint8ClampedArray(source.data),colors=[[255,255,255],[0,0,0],[220,48,38]]
  for(let y=0;y<badge.height;y++)for(let x=0;x<badge.width;x++) {
    const tx=badge.x+x,ty=badge.y+y
    if(tx<0||ty<0||tx>=source.width||ty>=source.height)continue
    const rgb=colors[badge.pixels[y*badge.width+x]]??colors[1],offset=(ty*source.width+tx)*4
    data.set([...rgb,255],offset)
  }
  // ImageData exposes dimensions through prototype getters, not own fields.
  return {width:source.width,height:source.height,data}
}
