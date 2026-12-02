import { expect, it } from 'vitest'
import { imageWindowSize } from './imageWindowPolicy'

const version = '0.2.2.3'

it.each([
  'tlsr8359_hanshow', 'tlsr8359_hsel', 'hs_nebular420', 'hs_nebular213', 'hs_nowa154',
  'om6626_zkcxxb', 'om6626_zkc42b', 'om6626_zkc21b', 'om6626_hsela',
  'gr5331_zkel', 'gr551x_zkel', 'gr5513_zkel_internal', 'gr5515_zkc42vm',
])('allows four direct and two gallery packets for %s', board => {
  expect(imageWindowSize(board, version, false)).toBe(4)
  expect(imageWindowSize(board, version, true)).toBe(2)
})

it('retains single-packet fallback for other platforms and firmware releases', () => {
  for (const board of ['nrf52832_priceetag', 'aesl22_nrf', 'da14585_aesl', 'future_board']) {
    expect(imageWindowSize(board, version, false)).toBe(1)
    expect(imageWindowSize(board, version, true)).toBe(1)
  }
  expect(imageWindowSize('tlsr8359_hanshow', '0.2.2.1', false)).toBe(1)
})
