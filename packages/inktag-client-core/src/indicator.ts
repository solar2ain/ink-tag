export type LedPolicy = 'off' | 'all' | 'critical'
export type LedSettings = { policy: LedPolicy }

const ledPolicyIds: Record<LedPolicy, number> = { off: 0, all: 1, critical: 3 }
const ledPolicies: Partial<Record<number, LedPolicy>> = { 0: 'off', 1: 'all', 3: 'critical' }
const LED_SETTINGS_PROTOCOL_VERSION = 1

export function decodeLedPolicy(value: number): LedSettings | null {
  const policy = ledPolicies[value]
  return policy ? { policy } : null
}

export function encodeLedSettings(settings: LedSettings): Uint8Array {
  const policy = ledPolicyIds[settings.policy]
  if (policy === undefined) throw new RangeError('状态灯策略无效')
  return Uint8Array.of(LED_SETTINGS_PROTOCOL_VERSION, policy)
}

export function decodeLedSettingsPayload(payload: Uint8Array): LedSettings | null {
  if (payload.length !== 2 || payload[0] !== LED_SETTINGS_PROTOCOL_VERSION) return null
  return decodeLedPolicy(payload[1])
}
