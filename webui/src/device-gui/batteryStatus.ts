// Match firmware's GUI_BATTERY_RED_MAX_MV. This is the icon ink threshold.
export const DEVICE_BATTERY_RED_MAX_MV = 2600

export function isBatteryIconLow(voltageMillivolts: number) {
  return voltageMillivolts > 0 && voltageMillivolts <= DEVICE_BATTERY_RED_MAX_MV
}
