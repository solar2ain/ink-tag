/** Compare three- or four-part numeric firmware versions, with an omitted revision treated as zero. */
export function compareFirmwareVersions(left: string, right: string): number {
  const parse = (value: string) => {
    if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))?$/.test(value)) throw new Error('固件版本号无效')
    const fields = value.split('.').map(Number)
    if (fields.some(n => !Number.isSafeInteger(n))) throw new Error('固件版本号无效')
    return [...fields, ...Array(4 - fields.length).fill(0)] as number[]
  }
  const a = parse(left), b = parse(right)
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1
  return 0
}
