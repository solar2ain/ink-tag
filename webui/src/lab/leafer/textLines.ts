import type { TextRun } from '../../../../packages/inktag-editor-core/src/index'

export function joinTextLines(lines: TextRun[][]) {
  return lines.flatMap((line, index) => {
    if (!line.length) return [{ text: index ? '\n' : '' }]
    return index ? [{ ...line[0], text: '\n' + line[0].text }, ...line.slice(1)] : line
  })
}

const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined

/** Break a display copy only. Saved text and formatted runs retain their original hard breaks. */
export function textLines(runs: TextRun[], width: number, measure: (run: TextRun) => number, wrap: boolean) {
  const lines: TextRun[][] = [[]]
  let used = 0
  const newline = () => { lines.push([]); used = 0 }
  for (const run of runs) {
    run.text.split(/\r\n?|\n/).forEach((paragraph, index) => {
      if (index) newline()
      if (!paragraph) return
      if (!wrap) {
        lines.at(-1)!.push({ ...run, text: paragraph, gap: index ? 0 : run.gap })
        return
      }
      const glyphs = segmenter ? Array.from(segmenter.segment(paragraph), part => part.segment) : Array.from(paragraph)
      for (let start = 0; start < glyphs.length;) {
        const gap = start || index ? 0 : run.gap ?? 0
        const piece = (end: number) => ({ ...run, gap, text: glyphs.slice(start, end).join('') })
        const fits = (end: number) => used + gap + measure(piece(end)) <= width
        if (used && !fits(start + 1)) newline()
        // Grow the search locally, avoiding repeated measurement of an entire long paragraph.
        let fit = start + 1, bound = fit
        while (bound < glyphs.length && fits(bound)) {
          fit = bound
          bound = Math.min(glyphs.length, start + (bound - start) * 2)
        }
        while (fit < bound) {
          const end = Math.ceil((fit + bound) / 2)
          if (fits(end)) fit = end
          else bound = end - 1
        }
        const part = piece(fit)
        lines.at(-1)!.push(part)
        used += gap + measure(part)
        start = fit
        if (start < glyphs.length) newline()
      }
    })
  }
  return lines
}
