import { afterEach, expect, it, vi } from 'vitest'
import { sendImageWindow } from './imageWindow'

function begin(size: 2 | 4 = 2) {
  const listener = { receive: (_value: Uint8Array | Error) => {}, cancel: (_error: Error) => {} }
  const sent: number[] = []
  const confirmed: number[] = []
  const task = sendImageWindow({ size, listener, chunkSize: 10, start: 60, data: new Uint8Array(90),
    isCurrent: () => true, write: async offset => { sent.push(offset) },
    onAck: end => { confirmed.push(end) }, timeout: 1000 })
  const result = task.then(() => null, (error: Error) => error)
  const ack = (end: number) => {
    const value = new Uint8Array(4)
    new DataView(value.buffer).setUint32(0, end, true)
    listener.receive(value)
  }
  return { listener, sent, confirmed, result, ack }
}

afterEach(() => vi.useRealTimers())

it.each([2, 4] as const)('confirms first DATA alone and holds at most %i outstanding', async size => {
  const run = begin(size)
  expect(run.sent).toEqual([60])
  run.ack(70)
  await vi.waitFor(() => expect(run.sent).toHaveLength(1 + size))
  for (let end = 80; end <= 150; end += 10) {
    await vi.waitFor(() => expect(run.sent).toContain(end - 10))
    if (end === 150) expect(run.confirmed.at(-1)).toBe(140)
    run.ack(end)
  }
  expect(await run.result).toBeNull()
  expect(run.confirmed).toHaveLength(9)
})

it('stops on an unexpected offset before sending new DATA', async () => {
  const run = begin()
  run.ack(70)
  await vi.waitFor(() => expect(run.sent).toHaveLength(3))
  run.ack(90)
  expect((await run.result)?.message).toContain('偏移异常')
  run.ack(80)
  expect(run.confirmed).toEqual([70])
  expect(run.sent).toHaveLength(3)
})

it('retains confirmed progress on missing ACK, and terminates on cancellation', async () => {
  vi.useFakeTimers()
  const timeout = begin()
  timeout.ack(70)
  await vi.advanceTimersByTimeAsync(1000)
  expect((await timeout.result)?.message).toContain('超时')
  expect(timeout.confirmed).toEqual([70])
  const cancelled = begin()
  cancelled.listener.cancel(new Error('cancelled'))
  expect((await cancelled.result)?.message).toBe('cancelled')
  expect(cancelled.sent).toEqual([60])
})

it.each([true, false])('keeps native writes bounded after an early product ACK (resolved=%s)', async resolves => {
  vi.useFakeTimers()
  const listener = { receive: (_value: Uint8Array | Error) => {}, cancel: (_error: Error) => {} }
  let finishWrite: () => void = () => {}
  const write = vi.fn(() => new Promise<void>(resolve => { finishWrite = resolve }))
  let finished = false
  let error: Error | undefined
  const result = sendImageWindow({ size: 2, data: new Uint8Array(10), chunkSize: 10, start: 0,
    listener, isCurrent: () => true, write, onAck: () => {}, timeout: 1000 })
    .then(() => { finished = true }, cause => { finished = true; error = cause })
  listener.receive(Uint8Array.of(10, 0, 0, 0))
  await vi.advanceTimersByTimeAsync(900)
  expect(finished).toBe(false)
  if (resolves) finishWrite()
  await vi.advanceTimersByTimeAsync(100)
  expect(finished).toBe(true)
  if (resolves) expect(error).toBeUndefined()
  else expect(error?.message).toContain('超时')
  expect(write).toHaveBeenCalledOnce()
  await result
})
