import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest'
import { acquireImageLink } from './imageLink'
import { InkTagClient, ProtocolV2Error } from './client'
import { CommandV2, StatusV2, CapabilityV2, CapabilityExtensionV2, TransferDescriptorFlagV2 } from './generatedCommandsV2'
import * as packbits from './packbits'
import * as preferences from '../preferences'
import { makeScreenConfig } from './screen'
import { useDeviceStore } from '../store/device'
import { db } from '../data/db'
import Dexie from 'dexie'

vi.mock('./imageLink', async (original) => ({
  ...await original<typeof import('./imageLink')>(), acquireImageLink: vi.fn(),
}))
const original = useDeviceStore.getState()
let order: string[]
let client: any
let close: Mock<() => Promise<void>>
const screen = makeScreenConfig({ driver: 0x13, color: 2, transform: 0,
  width: 8, height: 8, visibleX: 0, visibleY: 0, visibleWidth: 8, visibleHeight: 8 })
const upload = (stored: boolean) => client.sendCanvasV2({ toDataURL: () => 'data:image/png;base64,x' },
  [{ step: 'bw', data: new Uint8Array([1, 2, 3]) }], 1, screen, 'shared', stored, 'image', undefined, false)

beforeEach(() => {
  vi.clearAllMocks()
  order = []
  client = new InkTagClient() as any
  client.device = { id: 'live' }
  client.server = { connected: true }
  client.characteristic = {}
  client.protocolV2 = true
  client.v2WritePayload = 20
  useDeviceStore.setState({ connection: 'connected', deviceId: 'live',
    bleAddress: 'D2:A3:11:07:63:CF', boardId: 'future_board',
    capabilities: { ...original.capabilities, imageMetadata: false } })
  close = vi.fn(async () => { order.push('release') })
  vi.mocked(acquireImageLink).mockImplementation(async (_address, _board, current) => {
    expect(current()).toBe(true)
    order.push('acquire')
    return { close }
  })
  client.requestV2 = vi.fn(async (op: number) => {
    order.push(op === CommandV2.TRANSFER_BEGIN ? 'begin' : 'abort')
    return { payload: new Uint8Array([1, 7, 20, 0, 1]) }
  })
  client.writeV2TransferChunk = vi.fn(async () => { order.push('data-ack') })
  client.waitForV2Completion = vi.fn(async () => new Uint8Array())
  client.commitV2Transfer = vi.fn(async () => { order.push('commit'); return { payload: new Uint8Array([7]) } })
  client.listStoredImages = vi.fn(async () => {})
  vi.spyOn(db.deviceSlotPreviews, 'put').mockResolvedValue('preview')
})
afterEach(() => { useDeviceStore.setState(original); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it.each([false, true])('actual direct/stored caller acquires before BEGIN and releases after DATA ACK before COMMIT: %s', async (stored) => {
  let ack: () => void
  client.writeV2TransferChunk = vi.fn(() => new Promise<void>((resolve) => {
    order.push('data-start')
    ack = () => { order.push('data-ack'); resolve() }
  }))
  const task = upload(stored)
  await vi.waitFor(() => expect(order).toEqual(['acquire', 'begin', 'data-start']))
  expect(close).not.toHaveBeenCalled()
  ack!()
  await task
  expect(order).toEqual(['acquire', 'begin', 'data-start', 'data-ack', 'release', 'commit'])
  expect(close).toHaveBeenCalledTimes(1)
})

it.each([false, true])('optional bridge failure preserves ordinary product transfer: %s', async (stored) => {
  vi.mocked(acquireImageLink).mockResolvedValue(null)
  await upload(stored)
  expect(order).toEqual(['begin', 'data-ack', 'commit'])
  expect(close).not.toHaveBeenCalled()
})

it('publishes only acknowledged progress while a later DATA ACK is pending', async () => {
  client.v2WritePayload = 20
  let finish: (() => void) | undefined
  client.writeV2TransferChunk.mockImplementationOnce(async () => {})
    .mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
  const task = client.sendCanvasV2({ toDataURL: () => '' },
    [{ step: 'bw', data: new Uint8Array(40) }], 1, screen, 'progress', false, 'image')
  await vi.waitFor(() => expect(finish).toBeDefined())
  await vi.waitFor(() => expect(useDeviceStore.getState().actionProgress).toBe(0.5))
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
  finish!()
  await task
  expect(useDeviceStore.getState().action).toBe('idle')
})

it('yields after elapsed time without waiting for an exact byte boundary', async () => {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  let markTimer = false
  let timer: ReturnType<typeof setTimeout> | undefined
  client.writeV2TransferChunk.mockImplementationOnce(async () => {
    timer = setTimeout(() => { markTimer = true }, 0)
    now = 60
  }).mockImplementationOnce(async () => { expect(markTimer).toBe(true) })
  try {
    await client.sendCanvasV2({ toDataURL: () => '' },
      [{ step: 'bw', data: new Uint8Array(40) }], 1, screen, 'yield', false, 'image')
  } finally { if (timer !== undefined) clearTimeout(timer) }
})

it.each([false, true])('confirmed direct completion cannot resurrect picture busy after early COMPLETE: consumed=%s', async consumed => {
  useDeviceStore.setState({ action: 'picture', actionDetail: 'sending' })
  client.commitV2Transfer.mockImplementation(async () => {
    // Actual COMPLETE handler clears the action before COMMIT resolves.
    useDeviceStore.getState().setAction('idle')
    return { payload: new Uint8Array(), completionConsumed: consumed }
  })
  await upload(false)
  expect(useDeviceStore.getState().action).toBe('idle')
  expect(useDeviceStore.getState().actionDetail).toBe('')
})

it.each([false, true])('actual direct/stored transfer does not automatically inspect native metadata during DATA: %s', async stored => {
  const sample = vi.fn(async () => {})
  vi.mocked(acquireImageLink).mockResolvedValue({ close, sample })
  await upload(stored)
  expect(sample).not.toHaveBeenCalled()
  expect(order).toEqual(['begin', 'data-ack', 'release', 'commit'])
  expect(close).toHaveBeenCalledTimes(1)
})

it('observes native ATT backlog separately when product ACK arrives first, without changing ordering', async () => {
  vi.stubGlobal('window', globalThis)
  let now = 0, finishWrite: () => void
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  client.requestV2 = (InkTagClient.prototype as any).requestV2
  client.passwordSupported = () => false
  const write = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finishWrite = resolve }))
    .mockResolvedValue(undefined)
  client.characteristic = { writeValueWithResponse: write }
  const events: Array<[string, number]> = []
  const observe = (phase: string, ms: number) => { events.push([phase, ms]) }
  const first = client.requestV2(CommandV2.TRANSFER_WRITE, new Uint8Array([1]), 0, 10000, 7, true, true, observe)
  await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
  now = 60
  client.handleV2Notification(new Uint8Array([CommandV2.TRANSFER_WRITE, 7, StatusV2.OK]))
  await first
  now = 61
  const second = client.requestV2(CommandV2.TRANSFER_WRITE, new Uint8Array([2]), 0, 10000, 8, true, true, observe)
  await vi.waitFor(() => expect(client.v2Pending.has(8)).toBe(true))
  expect(write).toHaveBeenCalledTimes(1)
  now = 120; finishWrite!()
  await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(2))
  now = 180
  client.handleV2Notification(new Uint8Array([CommandV2.TRANSFER_WRITE, 8, StatusV2.OK]))
  await second
  await client.writeQueue
  expect(events).toContainEqual(['attWrite', 120])
  expect(events).toContainEqual(['writeQueue', 59])
  expect(events).toContainEqual(['reply', 119])
})

it.each(['begin', 'data', 'cancel', 'commit'])('actual caller closes once without masking or replay after %s failure', async (mode) => {
  const error = new Error('original ' + mode)
  if (mode === 'begin') client.requestV2.mockRejectedValueOnce(error)
  if (mode === 'data' || mode === 'cancel') client.writeV2TransferChunk.mockRejectedValueOnce(error)
  if (mode === 'commit') client.commitV2Transfer.mockRejectedValueOnce(error)
  await expect(upload(true)).rejects.toBe(error)
  expect(close).toHaveBeenCalledTimes(1)
  expect(client.writeV2TransferChunk.mock.calls.length).toBeLessThanOrEqual(1)
  expect(client.commitV2Transfer.mock.calls.length).toBeLessThanOrEqual(1)
})

it.each(['generation', 'disconnect', 'device'])('stale %s while awaiting native acquisition cannot send BEGIN', async (mode) => {
  vi.mocked(acquireImageLink).mockImplementation(async () => {
    if (mode === 'generation') client.transferGeneration++
    if (mode === 'disconnect') client.server.connected = false
    if (mode === 'device') client.device = { id: 'other' }
    return { close }
  })
  await expect(upload(true)).rejects.toThrow('已停止')
  expect(client.requestV2).not.toHaveBeenCalled()
  expect(close).toHaveBeenCalledTimes(1)
})

it.each([false, true])('does not COMMIT or ABORT on a replacement connection during lease release: %s', async stored => {
  close.mockImplementation(async () => {
    client.transferGeneration++
    client.device = { id: 'replacement' }
    useDeviceStore.setState({ deviceId: 'replacement', bleAddress: 'D2:A3:11:26:B8:92' })
  })
  let failure: unknown
  try { await upload(stored) } catch (error) { failure = error }
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
  expect(order).not.toContain('abort')
  expect(String(failure)).toContain('已停止')
})

it.each([false, true])('does not ABORT a replacement peer when data failed before delayed lease cleanup: %s', async stored => {
  const error = new Error('original data failure')
  client.writeV2TransferChunk.mockRejectedValueOnce(error)
  close.mockImplementation(async () => {
    client.transferGeneration++
    client.device = { id: 'replacement' }
    useDeviceStore.setState({ deviceId: 'replacement', bleAddress: 'D2:A3:11:26:B8:92' })
  })
  await expect(upload(stored)).rejects.toBe(error)
  expect(order).not.toContain('abort')
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
})

it.each(['connection-generation', 'server', 'characteristic', 'disconnect-request', 'store-connection'])
('same peer with changed %s during native release cannot receive old COMMIT/ABORT', async mode => {
  close.mockImplementation(async () => {
    if (mode === 'connection-generation') client.connectionGeneration++
    if (mode === 'server') client.server = { connected: true }
    if (mode === 'characteristic') client.characteristic = {}
    if (mode === 'disconnect-request') client.disconnectRequested = true
    if (mode === 'store-connection') useDeviceStore.setState({ connection: 'idle' })
  })
  await expect(upload(true)).rejects.toThrow('已停止')
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
  expect(order).not.toContain('abort')
})

it('preserves acknowledged commit fact if connection changes while COMMIT is pending', async () => {
  client.runV2DisplayWork = vi.fn()
  client.commitV2Transfer.mockImplementation(async () => {
    client.connectionGeneration++
    return { payload: new Uint8Array([7]) }
  })
  await expect(upload(true)).rejects.toThrow('图片已提交')
  expect(client.commitV2Transfer).toHaveBeenCalledTimes(1)
  expect(client.runV2DisplayWork).not.toHaveBeenCalled()
  expect(client.listStoredImages).not.toHaveBeenCalled()
  expect(order).not.toContain('abort')
})

it('does not display or read back an old committed slot after connection changes during local preview caching', async () => {
  client.runV2DisplayWork = vi.fn()
  vi.mocked(db.deviceSlotPreviews.put).mockImplementation(() => Dexie.Promise.resolve().then(() => {
    client.server = { connected: true }
    return 'preview'
  }))
  await expect(client.sendCanvasV2({ toDataURL: () => 'data:original' },
    [{ step: 'bw', data: new Uint8Array([1]) }], 1, screen, 'shared', true, 'image', undefined, true))
    .rejects.toThrow('图片已提交')
  expect(vi.mocked(db.deviceSlotPreviews.put).mock.calls[0][0]).toMatchObject({ deviceId: 'live', slotId: 7 })
  expect(client.runV2DisplayWork).not.toHaveBeenCalled()
  expect(client.listStoredImages).not.toHaveBeenCalled()
  expect(order).not.toContain('abort')
})

it('does not continue post-commit readback after optional display switches connection', async () => {
  client.runV2DisplayWork = vi.fn(async () => { client.connectionGeneration++ })
  await expect(client.sendCanvasV2({ toDataURL: () => 'data:original' },
    [{ step: 'bw', data: new Uint8Array([1]) }], 1, screen, 'shared', true, 'image', undefined, true))
    .rejects.toThrow('图片已提交')
  expect(client.listStoredImages).not.toHaveBeenCalled()
  expect(order).not.toContain('abort')
})

it('does not restart compressed BEGIN on a replacement connection after its first ABORT', async () => {
  client.v2Capabilities = CapabilityV2.TRANSFER_PACKBITS_RLE
  client.v2WritePayload = 40
  vi.spyOn(packbits, 'packBitsIsWorthwhile').mockReturnValueOnce(true).mockReturnValueOnce(false)
  const originalRequest = client.requestV2.getMockImplementation()
  client.requestV2.mockImplementation(async (op: number) => {
    const value = await originalRequest(op)
    if (op === CommandV2.TRANSFER_ABORT) client.connectionGeneration++
    return value
  })
  await expect(upload(true)).rejects.toThrow('已停止')
  expect(order.filter(item => item === 'begin')).toHaveLength(1)
  expect(order.filter(item => item === 'abort')).toHaveLength(1)
})

it('queued COMMIT bytes never move to a replacement GATT characteristic', async () => {
  let resume: () => void
  client.writeQueue = new Promise<void>(resolve => { resume = resolve })
  const old = { writeValueWithResponse: vi.fn(async () => {}) }
  const replacement = { writeValueWithResponse: vi.fn(async () => {}) }
  client.characteristic = old
  const task = client.writePacket(new Uint8Array([CommandV2.TRANSFER_COMMIT, 7, 0]))
  const outcome = expect(task).rejects.toThrow('连接已改变')
  client.connectionGeneration++
  client.characteristic = replacement
  resume!()
  await outcome
  expect(old.writeValueWithResponse).not.toHaveBeenCalled()
  expect(replacement.writeValueWithResponse).not.toHaveBeenCalled()
})

it('failed old queued request cannot remove a new connection pending transaction with the same ID', async () => {
  vi.stubGlobal('window', globalThis)
  client.requestV2 = (InkTagClient.prototype as any).requestV2
  client.passwordSupported = () => false
  let resume: () => void
  client.writeQueue = new Promise<void>(resolve => { resume = resolve })
  client.characteristic = { writeValueWithResponse: vi.fn(async () => {}) }
  const old = client.requestV2(CommandV2.TRANSFER_COMMIT, new Uint8Array(), 0, 10000, 7)
  const oldOutcome = old.catch((error: unknown) => error)
  // The shared mailbox dispatches on a microtask; keep the native write queued
  // while testing replacement of the already-dispatched request's identity.
  await Promise.resolve()
  const pending = client.v2Pending.get(7)
  clearTimeout(pending.timer)
  pending.reject(new Error('original disconnect'))
  const replacement = { reject: vi.fn(), timer: undefined }
  client.v2Pending.set(7, replacement)
  client.connectionGeneration++
  client.characteristic = { writeValueWithResponse: vi.fn(async () => {}) }
  resume!()
  await oldOutcome
  await client.writeQueue
  await Promise.resolve()
  expect(client.v2Pending.get(7)).toBe(replacement)
  replacement.reject.mockClear()
  client.v2Pending.clear()
})

it.each(['data', 'commit'])('lost %s ACK never probes or retries the transaction on a replacement connection', async mode => {
  const timeout = new ProtocolV2Error(StatusV2.TIMEOUT)
  client.requestV2.mockImplementationOnce(async () => { client.connectionGeneration++; throw timeout })
  const task = mode === 'data'
    ? (InkTagClient.prototype as any).writeV2TransferChunk.call(client, 7, 1, 3, 0, new Uint8Array([1, 2, 3]))
    : (InkTagClient.prototype as any).commitV2Transfer.call(client, 7, 1, 3, null)
  await expect(task).rejects.toBe(timeout)
  expect(client.requestV2).toHaveBeenCalledTimes(1)
})

const qualifiedPanel = makeScreenConfig({ driver: 0x33, recipe: 2, color: 3, transform: 6,
  width: 400, height: 300, visibleX: 0, visibleY: 0, visibleWidth: 400, visibleHeight: 300 })

function qualifyRawWindow(compressed = false) {
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', { userAgent: 'Windows NT 10.0 Chrome/158.0.0.0' })
  useDeviceStore.setState({ boardId: 'om6626_zkc42b', firmwareVersion: '0.2.3.4' })
  client.imageMtu = 244
  client.v2WritePayload = 237
  client.requestV2.mockImplementation(async (op: number) => {
    order.push(op === CommandV2.TRANSFER_BEGIN ? 'begin' : 'abort')
    return { payload: Uint8Array.of(1, 7, 237, 0, 1) }
  })
  client.characteristic = {
    properties: { writeWithoutResponse: true },
    writeValueWithResponse: vi.fn(),
    writeValueWithoutResponse: vi.fn(async (_packet: Uint8Array) => {}),
  }
  const frames = client.characteristic.writeValueWithoutResponse.mock.calls as [Uint8Array][]
  const ack = (i: number, status: number = StatusV2.OK) => {
    const [sent] = frames[i]
    const reply = new Uint8Array(status === StatusV2.OK ? 7 : 3)
    reply.set([CommandV2.TRANSFER_WRITE, sent[1], status])
    if (status === StatusV2.OK) new DataView(reply.buffer).setUint32(3,
      new DataView(sent.buffer).getUint32(3, true) + (compressed ? new DataView(sent.buffer).getUint16(7, true) : sent.byteLength - 7), true)
    client.handleV2Notification(reply)
  }
  const start = (stored: boolean, layers = 1, contentType: 'image' | 'page' = 'image', slotId?: number) => client.sendCanvasV2({ toDataURL: () => 'data:image/png;base64,x' },
    Array.from({ length: layers }, () => ({ step: 'bw', data: compressed
      ? Uint8Array.from({ length: 15000 }, (_, i) => Math.floor(i / 12) % 251)
      : new Uint8Array(237 * 6) })),
    1, qualifiedPanel, 'test', stored, contentType, slotId, false)
  return { frames, ack, start }
}

it.each([[false, 2], [true, 2]] as const)('uses the TLSR window on a different panel and waits for every ACK (stored=%s, window=%i)', async (stored, windowSize) => {
  const { frames, ack, start } = qualifyRawWindow()
  useDeviceStore.setState({ boardId: 'tlsr8359_hanshow', firmwareBuildEdition: 'basic' })
  const task = start(stored)
  await vi.waitFor(() => expect(frames).toHaveLength(1))
  ack(0)
  await vi.waitFor(() => expect(frames).toHaveLength(1 + windowSize))
  for (let i = 1; i < 6; i += 1) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    expect(client.commitV2Transfer).not.toHaveBeenCalled()
    ack(i)
  }
  await task
  expect(client.writeV2TransferChunk).not.toHaveBeenCalled()
  expect(client.commitV2Transfer).toHaveBeenCalledOnce()
})

it.each([
  ['Android Chrome', 'om6626_zkc42b', false, 'lzo', 2],
  ['Android Chrome', 'om6626_zkc42b', true, 'rle', 2],
  ['Windows Chrome', 'tlsr8359_hanshow', true, 'lzo', 2],
  ['Macintosh Chrome', 'gr551x_zkel', false, 'rle', 2],
] as const)('validates compressed decoded offsets through %s on %s (stored=%s, codec=%s)', async (
  userAgent, boardId, stored, codec, windowSize,
) => {
  const { frames, ack, start } = qualifyRawWindow(true)
  vi.stubEnv('VITE_INKTAG_MOBILE_IMAGE_WINDOW', '1')
  vi.stubGlobal('navigator', { userAgent })
  useDeviceStore.setState({ boardId })
  client.v2Capabilities = codec === 'rle' ? CapabilityV2.TRANSFER_PACKBITS_RLE : 0
  client.v2CapabilityExtensions = codec === 'lzo' ? CapabilityExtensionV2.TRANSFER_LZO1X_2000 : 0
  const task = start(stored)
  await vi.waitFor(() => expect(frames).toHaveLength(1))
  const begin = client.requestV2.mock.calls[0][1] as Uint8Array
  expect(begin[3] & (codec === 'lzo' ? TransferDescriptorFlagV2.LZO1X : TransferDescriptorFlagV2.PACKBITS_RLE)).toBeTruthy()
  let offset = 0, i = 0, peak = 1
  while (offset < 15000) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    peak = Math.max(peak, frames.length - i)
    expect(frames.length - i).toBeLessThanOrEqual(windowSize)
    const [frame] = frames[i]
    const view = new DataView(frame.buffer)
    expect(view.getUint32(3, true)).toBe(offset)
    expect(frame.length).toBeLessThanOrEqual(244)
    offset += view.getUint16(7, true)
    expect(client.commitV2Transfer).not.toHaveBeenCalled()
    ack(i++)
  }
  await task
  expect(peak).toBeGreaterThan(1)
  expect(offset).toBe(15000)
  expect(client.commitV2Transfer).toHaveBeenCalledOnce()
})

it('drains the first plane and confirms the next plane’s first DATA before filling the window again', async () => {
  const { frames, ack, start } = qualifyRawWindow()
  const task = start(false, 2)
  for (let i = 0; i < 6; i += 1) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    expect(frames.length).toBeLessThanOrEqual(6)
    ack(i)
  }
  await vi.waitFor(() => expect(frames).toHaveLength(7))
  const [firstSecondPlane] = frames[6]
  expect(new DataView(firstSecondPlane.buffer).getUint32(3, true)).toBe(6 * 237)
  ack(6)
  await vi.waitFor(() => expect(frames).toHaveLength(9))
  for (let i = 7; i < 12; i += 1) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    ack(i)
  }
  await task
  expect(client.commitV2Transfer).toHaveBeenCalledOnce()
})

it('aborts a negative DATA response and uses the serial path on a new attempt', async () => {
  const { frames, ack, start } = qualifyRawWindow()
  const result = start(true).catch((error: Error) => error)
  await vi.waitFor(() => expect(frames).toHaveLength(1))
  ack(0)
  await vi.waitFor(() => expect(frames).toHaveLength(3))
  ack(1, StatusV2.BUSY)
  expect(await result).toBeInstanceOf(ProtocolV2Error)
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
  expect(order).toContain('abort')
  await start(true)
  expect(client.writeV2TransferChunk).toHaveBeenCalledTimes(6)
  expect(frames).toHaveLength(3)
  await start(false)
  expect(frames).toHaveLength(3)
})

it.each([false, true])('uses serial on Android in the release build (stored=%s)', async stored => {
  const { frames, start } = qualifyRawWindow()
  vi.stubEnv('VITE_INKTAG_MOBILE_IMAGE_WINDOW', '0')
  vi.stubGlobal('navigator', { userAgent: 'Android Chrome' })
  await start(stored)
  expect(frames).toHaveLength(0)
  expect(client.writeV2TransferChunk).toHaveBeenCalledTimes(6)
  expect(useDeviceStore.getState().logs.some(log => log.message.includes('正式版手机逐包'))).toBe(true)
})

it('applies independent direct and slot overrides without bypassing link eligibility', async () => {
  const { frames, ack, start } = qualifyRawWindow()
  const originalPreferences = preferences.getPreferences()
  vi.spyOn(preferences, 'getPreferences').mockReturnValue({
    ...originalPreferences, imageSendConfirmation: '1', imageSlotConfirmation: '2',
  })
  await start(false)
  expect(frames).toHaveLength(0)
  expect(client.writeV2TransferChunk).toHaveBeenCalledTimes(6)
  const task = start(true)
  for (let i = 0; i < 6; i++) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    ack(i)
  }
  await task
  useDeviceStore.setState({ firmwareVersion: '0.2.2.1' })
  await start(true)
  expect(frames).toHaveLength(6)
  expect(client.writeV2TransferChunk).toHaveBeenCalledTimes(12)
})

it.each([false, true])('uses the creation-page slot preference for an explicit target (occupied=%s)', async occupied => {
  const { frames, ack, start } = qualifyRawWindow()
  useDeviceStore.setState({
    resourceReadState: 'idle',
    imageStoreInfo: { fixedSlotCount: 15, occupiedIds: occupied ? [7] : [] } as any,
  })
  vi.spyOn(preferences, 'getPreferences').mockReturnValue({
    ...preferences.getPreferences(), imageSendConfirmation: '1', imageSlotConfirmation: '2',
  })
  const task = start(true, 1, 'page', 7)
  for (let i = 0; i < 6; i++) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    expect(client.commitV2Transfer).not.toHaveBeenCalled()
    ack(i)
  }
  await task
  expect(frames).toHaveLength(6)
  expect(client.writeV2TransferChunk).not.toHaveBeenCalled()
  expect(client.commitV2Transfer).toHaveBeenCalledOnce()
})

it('publishes confirmed progress within 100 ms while a two-packet transfer is still running', async () => {
  vi.useFakeTimers()
  try {
    const { frames, ack, start } = qualifyRawWindow()
    const task = start(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(frames).toHaveLength(1)
    ack(0)
    await vi.advanceTimersByTimeAsync(100)
    expect(frames).toHaveLength(3)
    expect(useDeviceStore.getState().actionProgress).toBeCloseTo(1 / 6)
    expect(client.commitV2Transfer).not.toHaveBeenCalled()
    for (let i = 1; i < 6; i++) {
      ack(i)
      await vi.advanceTimersByTimeAsync(0)
    }
    await task
  } finally {
    vi.useRealTimers()
  }
})

it('uses serial when the device negotiates a smaller DATA frame', async () => {
  const { frames, start } = qualifyRawWindow()
  client.requestV2.mockResolvedValue({ payload: Uint8Array.of(1, 7, 120, 0, 1) })
  await start(true)
  expect(frames).toHaveLength(0)
  expect(client.writeV2TransferChunk).toHaveBeenCalled()
})

it('disconnects when a failed window cannot confirm ABORT', async () => {
  const { frames, ack, start } = qualifyRawWindow()
  // One successful BEGIN, followed by an unconfirmed ABORT.
  client.requestV2.mockReset()
    .mockResolvedValueOnce({ payload: Uint8Array.of(1, 7, 237, 0, 1) })
    .mockRejectedValueOnce(new Error('abort timeout'))
  client.disconnect = vi.fn()
  const result = start(true).catch((error: Error) => error)
  await vi.waitFor(() => expect(frames).toHaveLength(1))
  ack(0, StatusV2.BUSY)
  expect((await result).message).toContain('重新连接')
  expect(client.disconnect).toHaveBeenCalledOnce()
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
})

it.each([true, false])('releases a RAW DATA link only when cancellation is unconfirmed (confirmed=%s)', async confirmed => {
  const { frames, start } = qualifyRawWindow()
  client.disconnect = vi.fn()
  const transfer = start(true).catch((error: Error) => error)
  await vi.waitFor(() => expect(frames).toHaveLength(1))
  if (!confirmed) client.requestV2.mockRejectedValueOnce(new Error('cancel timeout'))
  const cancellation = client.stopDeviceWork()
  if (confirmed) await cancellation
  else await expect(cancellation).rejects.toThrow('重新连接')
  expect(await transfer).toBeInstanceOf(Error)
  expect(client.disconnect).toHaveBeenCalledTimes(confirmed ? 0 : 1)
  expect(frames).toHaveLength(1)
  expect(client.commitV2Transfer).not.toHaveBeenCalled()
  expect(client.requestV2.mock.calls.map(([op]: [number]) => op)).toEqual([CommandV2.TRANSFER_BEGIN, CommandV2.CANCEL])
})

it('keeps the connection when cancellation is unconfirmed after direct DATA has ended', async () => {
  const { frames, start, ack } = qualifyRawWindow()
  client.disconnect = vi.fn()
  let refreshed = () => {}
  client.waitForV2Completion.mockImplementation(() => new Promise<Uint8Array>(resolve => {
    refreshed = () => resolve(new Uint8Array())
  }))
  const transfer = start(false).catch((error: Error) => error)
  for (let i = 0; i < 6; i++) {
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(i))
    ack(i)
  }
  await vi.waitFor(() => expect(client.commitV2Transfer).toHaveBeenCalledOnce())
  client.requestV2.mockRejectedValueOnce(new Error('cancel timeout'))
  await expect(client.stopDeviceWork()).rejects.toThrow('cancel timeout')
  expect(client.disconnect).not.toHaveBeenCalled()
  refreshed()
  await transfer
})
