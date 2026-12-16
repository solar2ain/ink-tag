import { compareFirmwareVersions } from './firmwareVersion'

export function imageWindowSize(board: string, version: string): 1 | 2 {
  try {
    if (compareFirmwareVersions(version, '0.2.2.3') < 0) return 1
  } catch {
    return 1
  }
  const value = board.trim().toLowerCase()
  const platform = value.startsWith('hs_nebular') || value.startsWith('hs_nowa')
    ? 'tlsr8359' : value.split('_', 1)[0]
  switch (platform) {
    case 'tlsr8359':
    case 'om6626':
    case 'gr5331':
    case 'gr551x':
    case 'gr5513':
    case 'gr5515':
      return 2
    default:
      return 1
  }
}
