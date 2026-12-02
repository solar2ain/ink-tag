import { expect, it } from 'vitest'
import { rawImageWindowSize } from './rawImageWindowPolicy'

const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158.0.0.0 Safari/537.36'
const version = '0.2.2.3'

it.each([
  'tlsr8359_hanshow', 'tlsr8359_hsel', 'hs_nebular420', 'hs_nebular213', 'hs_nowa154',
  'om6626_zkcxxb', 'om6626_zkc42b', 'om6626_zkc21b', 'om6626_hsela',
  'gr5331_zkel', 'gr551x_zkel', 'gr5513_zkel_internal', 'gr5515_zkc42vm',
])('allows four direct and two gallery packets for %s', board => {
  expect(rawImageWindowSize(board, version, false, chrome)).toBe(4)
  expect(rawImageWindowSize(board, version, true, chrome)).toBe(2)
})

it('retains single-packet fallback for other platforms, client environments and firmware releases', () => {
  for (const board of ['nrf52832_priceetag', 'aesl22_nrf', 'da14585_aesl', 'future_board']) {
    expect(rawImageWindowSize(board, version, false, chrome)).toBe(1)
    expect(rawImageWindowSize(board, version, true, chrome)).toBe(1)
  }
  expect(rawImageWindowSize('tlsr8359_hanshow', '0.2.2.1', false, chrome)).toBe(1)
  for (const ua of [chrome + ' Edg/158.0', 'Android Chrome/158.0', 'Macintosh Chrome/158.0', 'iPhone Safari/537.36']) {
    expect(rawImageWindowSize('tlsr8359_hanshow', version, true, ua)).toBe(1)
  }
})
