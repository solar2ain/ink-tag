import type { DeviceCapabilities } from '../types'
import { canonicalBoardId, dialogOtaTarget, firmwareFamilyProfile, omZkcOtaTarget, TLSR_FIRMWARE_FAMILY } from './boards'

export interface OtaFile { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }

export type OtaType = DeviceCapabilities['ota']
type OtaAdapter = Record<string, (...args: any[]) => any>

export interface OtaAdapters {
  NordicDfu?: OtaAdapter
  GoodixOta?: OtaAdapter
  OnMicroOta?: OtaAdapter
  DialogSuota?: OtaAdapter
  TelinkOta?: OtaAdapter
}

export interface ParsedOtaPackage {
  type: Exclude<OtaType, 'none'>
  payload: any
  summary: string
}

export function otaFileHint(type: OtaType) {
  if (type === 'nordic') return 'Nordic application-only OTA ZIP；未签名包仅适用于允许它的开源 nRF52811 Recovery'
  if (type === 'goodix') return '与当前 GR 主板匹配并带发布签名的 InkTag OTA ZIP'
  if (type === 'onmicro') return '与当前 OM6626 主板匹配并带发布签名的单槽 Recovery OTA ZIP'
  if (type === 'dialog') return 'DA14585 SDK6 pQ SUOTA .img'
  if (type === 'telink') return 'TLSR8359 单槽 Recovery OTA ZIP（旧版裸 .bin 仍可用于调试）'
  return '连接设备后识别更新格式'
}

export function assertApplicationPackageFamily(type: 'goodix' | 'onmicro', identity: string, target: string) {
  const current = canonicalBoardId(identity)
  const family = firmwareFamilyProfile(current)
  const legacy = type === 'goodix'
    ? target === 'gr551x_zkc42v' && ['gr551x_zkc42vm', 'gr551x_zkc42v'].includes(current)
    : target === omZkcOtaTarget(current)
  if (!current || (family ? family.ota !== type || family.packageTarget !== target : current !== target && !legacy)) {
    throw new Error('固件与当前设备的固件系列不匹配')
  }
}

export function assertTelinkPackageTarget(boardId: string, manifest?: { board?: string; compatible_boards?: string[] }) {
  const current = canonicalBoardId(boardId)
  if (current === TLSR_FIRMWARE_FAMILY) {
    if (manifest?.board !== TLSR_FIRMWARE_FAMILY) throw new Error('固件与当前 TLSR8359 固件系列不匹配')
    return
  }
  // Preserve only the existing installed-target path; do not infer a PCB or
  // widen compatibility merely from a TLSR/HS9118-looking product prefix.
  if (boardId && !new Set(['hs_nowa154', 'hs_nebular420']).has(current)) throw new Error(`当前设备 ${boardId} 不是已识别的 TLSR8359 固件目标`)
  const target = manifest?.board
  const compatible = (manifest?.compatible_boards || []).map(canonicalBoardId)
  if (boardId && target && canonicalBoardId(target) !== current &&
      !(target === TLSR_FIRMWARE_FAMILY && compatible.includes(current))) {
    throw new Error(`固件目标为 ${target}，当前设备固件标识为 ${current}`)
  }
}

export function assertNordicPackageTarget(boardId: string, signedBoard: string) {
  if (!boardId) return // An offline inspection has no selected hardware.
  const current=canonicalBoardId(boardId==='nrf52811_aesl'?'aesl22_nrf':boardId)
  if (!['aesl22_nrf','nrf52832_priceetag'].includes(current) || current!==signedBoard)
    throw new Error('固件与当前 Nordic 主板不匹配，请选择对应主板的 OTA 包')
}

export async function parseOtaPackageWithAdapters(adapters: OtaAdapters, type: OtaType, file: OtaFile, boardId: string): Promise<ParsedOtaPackage> {
  if (type === 'none') throw new Error('当前设备不支持 OTA')
  if (type === 'nordic') {
    const payload = await adapters.NordicDfu!.parsePackage(file)
    assertNordicPackageTarget(boardId,payload.verified?.board)
    return { type, payload, summary: `${file.name} · 应用 ${payload.firmware.length} bytes · ${payload.verified?.publisherVerified ? '签名' : '未签名'}初始化包 ${payload.initPacket.length} bytes` }
  }
  if (type === 'goodix') {
    const payload = await adapters.GoodixOta!.parsePackage(file)
    if (boardId) assertApplicationPackageFamily('goodix', boardId, payload.manifest.board)
    return {
      type,
      payload,
      summary: `${file.name} · ${payload.manifest.chip} / ${payload.manifest.board} · ` +
        `版本 ${payload.manifest.release} (${payload.manifest.releaseVersion}) · ` +
        `兼容纪元 ${payload.manifest.compatibilityEpoch} · 应用 ${payload.application.size} bytes · ` +
        (payload.signatureStatus === 'unsigned' ? '未签名 base 固件（CRC 已校验）' : `已验证签名密钥 ${payload.manifest.signature.key_id}`),
    }
  }
  if (type === 'onmicro') {
    const payload = await adapters.OnMicroOta!.parsePackage(file)
    if (boardId) assertApplicationPackageFamily('onmicro', boardId, payload.manifest.board)
    return { type, payload, summary: `${file.name} · ${payload.manifest.chip} / ${payload.manifest.board} · 应用 ${payload.application.size} bytes · ${payload.signatureStatus === 'unsigned' ? '未签名 base 固件（CRC 已校验）' : `已验证签名密钥 ${payload.manifest.signature.key_id}`}` }
  }
  if (type === 'telink') {
    const payload = await adapters.TelinkOta!.parsePackage(file)
    assertTelinkPackageTarget(boardId, payload.manifest)
    return { type, payload, summary: `${file.name} · TLSR8359 单应用 ${payload.firmware.length} bytes · CRC32 ${payload.crc32.toString(16).padStart(8, '0').toUpperCase()}` }
  }
  if (boardId && !dialogOtaTarget(boardId)) throw new Error(`当前主板 ${boardId} 不是 DA14585 AESL 目标`)
  const payload = await adapters.DialogSuota!.parsePackage(file)
  return { type, payload, summary: `${file.name} · SDK6 pQ ${payload.version} · 应用 ${payload.codeSize} bytes` }
}
