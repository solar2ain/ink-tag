import { calligraphyFont } from './bundledFonts'
export const fontOptions = [
  calligraphyFont,
  { id: 'kai', label: '楷体', family: 'KaiTi, "STKaiti", "Kaiti SC", serif' },
] as const

export const systemFontOptions = [
  { label: '黑体', family: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif' },
  { label: '宋体', family: '"Songti SC", SimSun, "Noto Serif CJK SC", "Noto Serif SC", serif' },
] as const
