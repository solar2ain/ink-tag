// Pure descriptors shared with non-DOM renderers; loading remains a Web concern.
export const calligraphyFamily = '"InkTag Ma Shan Zheng"'
export const calligraphyFont = { id: 'ma-shan-zheng', label: '马善政书法', family: calligraphyFamily } as const

export const displayFonts = [
  { asset: 'kuaile', label: '站酷快乐体', family: '"InkTag ZCOOLKuaiLe"' },
  { asset: 'xiaowei', label: '站酷小薇体', family: '"InkTag ZCOOLXiaoWei"' },
  { asset: 'longcang', label: '龙藏体', family: '"InkTag LongCang"' },
  { asset: 'zhimang', label: '志莽行书', family: '"InkTag ZhiMangXing"' },
] as const
