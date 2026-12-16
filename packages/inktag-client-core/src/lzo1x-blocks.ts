import { encodeLzo1x, LZO_MAX_DECODED_BLOCK } from './lzo1x'
import type { PackBitsBlock } from './packbits'

export function buildLzo1xBlocks(
  data: Uint8Array<ArrayBufferLike>, decodedOffset = 0, encodedLimit = 220,
): PackBitsBlock[] {
  if (!Number.isInteger(encodedLimit) || encodedLimit < 5 || !Number.isInteger(decodedOffset) || decodedOffset < 0) {
    throw new Error('Invalid LZO block budget/offset')
  }
  const blocks: PackBitsBlock[] = []
  let offset = 0
  while (offset < data.length) {
    let count = Math.min(LZO_MAX_DECODED_BLOCK, data.length - offset)
    let encoded = encodeLzo1x(data.subarray(offset, offset + count))
    if (encoded.length > encodedLimit) {
      let low = 1, high = count - 1, best = 0
      while (low <= high) {
        const probe = Math.floor((low + high) / 2)
        const candidate = encodeLzo1x(data.subarray(offset, offset + probe))
        if (candidate.length <= encodedLimit) { best = probe; encoded = candidate; low = probe + 1 }
        else high = probe - 1
      }
      if (!best) throw new Error('LZO block budget cannot hold one byte')
      count = best
    }
    blocks.push({ decodedOffset: decodedOffset + offset, decodedLength: count, encoded })
    offset += count
  }
  return blocks
}
