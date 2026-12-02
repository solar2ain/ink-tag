import { boardDisplayName } from './boards'

export function rawImageWindowSize(board: string, version: string, stored: boolean, userAgent: string): 1 | 2 | 4 {
  if (version !== '0.2.2.3' || !/Windows NT.*Chrome\//.test(userAgent) || /(?:Edg|OPR)\//.test(userAgent)) return 1
  // The queue is a transport property of the MCU family. Board aliases are
  // normalized before selecting it, regardless of the fitted display or App edition.
  const [platform] = boardDisplayName(board).split('_', 1)
  switch (platform) {
    case 'tlsr8359':
    case 'om6626':
    case 'gr5331':
    case 'gr551x':
    case 'gr5513':
    case 'gr5515':
      return stored ? 2 : 4
    default:
      return 1
  }
}
