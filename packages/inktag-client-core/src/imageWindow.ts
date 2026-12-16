import type { PackBitsBlock } from './packbits'

export type ImageDataListener = {
  receive(value: Uint8Array | Error): void
  cancel(reason: Error): void
}

/** Send ordered GATT writes while allowing a bounded number of product ACKs to be pending. */
export async function sendImageWindow({
  size, data, chunkSize, start, blocks, listener, isCurrent, write, onAck, firstTimeout, timeout = 12000,
}: {
  size: 2 | 4
  data: Uint8Array
  chunkSize: number
  start: number
  blocks?: readonly PackBitsBlock[]
  listener: ImageDataListener
  isCurrent: () => boolean
  write: (offset: number, chunk: Uint8Array, canWrite: () => boolean, decodedLength?: number) => Promise<void>
  onAck: (end: number, bytes: number) => void
  firstTimeout?: number
  timeout?: number
}) {
  const now = () => globalThis.performance?.now?.() ?? Date.now()
  const pending: Array<{ end: number; length: number; deadline: number }> = []
  let cursor = 0, confirmed = start, blockIndex = 0
  let failure: Error | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let writeDeadline: number | undefined
  let wake: (() => void) | undefined
  let rejectWait: ((reason: Error) => void) | undefined
  const active = () => !failure && isCurrent()
  const stop = (reason: Error) => {
    if (failure) return
    failure = reason
    rejectWait?.(reason)
  }
  const arm = () => {
    clearTimeout(timer)
    // A product ACK can arrive before the browser finishes its write.
    const deadline = pending[0]?.deadline ?? writeDeadline
    if (deadline !== undefined) {
      timer = setTimeout(() => stop(new Error('蓝牙图片分块发送或确认超时')),
        Math.max(0, deadline - now()))
    }
  }
  const changed = () => new Error('图片传输已停止：设备连接或任务已改变')
  listener.cancel = stop
  listener.receive = (value) => {
    if (failure) return
    if (!isCurrent()) return stop(changed())
    if (value instanceof Error) return stop(value)
    const end = value.byteLength === 4
      ? new DataView(value.buffer, value.byteOffset, 4).getUint32(0, true) : -1
    const block = pending[0]
    if (!block || end !== block.end) {
      stop(new Error(`设备确认的图片偏移异常：收到 ${end} B，预期 ${block?.end ?? '无待确认分块'}`))
      return
    }
    pending.shift()
    confirmed = end
    onAck(end, block.length)
    arm()
    wake?.()
  }
  const wait = (operation: Promise<void>) => new Promise<void>((resolve, reject) => {
    rejectWait = reject
    operation.then(resolve, reject)
    if (failure) reject(failure)
  })

  try {
    while (cursor < data.byteLength || pending.length) {
      if (failure) throw failure
      if (!isCurrent()) throw changed()
      // Confirm the first actual DATA of each plane by itself. Beginning a
      // new plane can synchronously drive the panel, and browsers may not
      // expose their maximum write-without-response size.
      if (pending.length >= size || (pending.length && confirmed === start) || cursor === data.byteLength) {
        await wait(new Promise<void>(resolve => { wake = resolve }))
        wake = undefined
        continue
      }
      const offset = start + cursor
      const block = blocks?.[blockIndex++]
      if (blocks && (!block || block.decodedOffset !== offset || block.decodedLength <= 0 ||
          cursor + block.decodedLength > data.byteLength)) {
        throw new Error('压缩图片分块偏移异常')
      }
      const chunk = block?.encoded ?? data.subarray(cursor, cursor + chunkSize)
      const length = block?.decodedLength ?? chunk.byteLength
      writeDeadline = now() + (cursor === 0 ? firstTimeout ?? timeout : timeout)
      pending.push({ end: offset + length, length: chunk.byteLength, deadline: writeDeadline })
      if (pending.length === 1) arm()
      await wait(write(offset, chunk, active, block?.decodedLength))
      writeDeadline = undefined
      if (!pending.length) clearTimeout(timer)
      cursor += length
    }
    if (failure) throw failure
    if (!isCurrent()) throw changed()
  } finally {
    clearTimeout(timer)
    listener.receive = () => undefined
    listener.cancel = () => undefined
  }
}
