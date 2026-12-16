export * from '../../../packages/inktag-client-core/src/imageWindowPolicy'

export function browserAllowsImageWindow(): boolean {
  const { userAgent, maxTouchPoints, platform } = navigator
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
    (/^Mac/.test(platform) && maxTouchPoints > 1)
  return !mobile || import.meta.env.VITE_INKTAG_MOBILE_IMAGE_WINDOW === '1'
}
