export function imageWindowSize(board: string, version: string, stored: boolean): 1 | 2 | 4 {
  if (version !== '0.2.2.3') return 1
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
      return stored ? 2 : 4
    default:
      return 1
  }
}
