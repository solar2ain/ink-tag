import { expect, it } from 'vitest'
import { imageWindowSize } from './imageWindowPolicy'

it.each([
  'tlsr8359_hanshow', 'tlsr8359_hsel', 'hs_nebular420', 'hs_nebular213', 'hs_nowa154',
  'om6626_zkcxxb', 'om6626_zkc42b', 'om6626_zkc21b', 'om6626_zkc21v', 'om6626_hsela',
  'gr5331_zkel', 'gr551x_zkel', 'gr5513_zkel_internal', 'gr5515_zkc42vm',
])('allows two packets for direct and gallery uploads for %s', board => {
  for (const version of ['0.2.2.3', '0.2.2.10', '0.2.3.3', '0.2.3.4', '0.3.0']) {
    expect(imageWindowSize(board, version)).toBe(2)
  }
})

it('retains single-packet fallback for other platforms and firmware releases', () => {
  for (const board of ['nrf52832_priceetag', 'aesl22_nrf', 'da14585_aesl', 'future_board']) {
    expect(imageWindowSize(board, '0.2.3.4')).toBe(1)
  }
  for (const version of ['0.2.2', '0.2.2.1', '0.2.2.2', '0.1.12.9', '', '0.2.3.4-invalid', '0.2.3.4.5']) {
    expect(imageWindowSize('tlsr8359_hanshow', version)).toBe(1)
  }
})
