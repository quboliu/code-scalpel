/* Ported from code-scalpel's src/components/doc-collection/markdown-headings.ts.
   Verbatim slug/id/extraction logic (so outline ids match what MarkdownView renders on
   its h1..h6), plus one v2 adaptation: each heading also records its 0-based source
   `line`, used to scroll the CodeMirror editor to the heading in 源码/Live modes (v1 was
   reading-only and didn't need it). */

export interface MarkdownHeading {
  id: string
  depth: number
  text: string
  /** 0-based line index of the heading in the raw markdown source. */
  line: number
}

type HeadingCounts = Record<string, number>

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/
const HEADING_RE = /^ {0,3}(#{1,6})(?:\s+|$)(.*?)\s*$/
const LIST_HEADING_RE = /^ {0,3}(?:[-+*]|\d+[.)])\s+(#{1,6})(?:\s+|$)(.*?)\s*$/
const HTML_COMMENT_START_RE = /^ {0,3}<!--/
const HTML_COMMENT_END_RE = /-->/
const PUNCTUATION_OR_SYMBOL_RE = new RegExp('[\\p{P}\\p{S}]', 'u')

export function normalizeHeadingText(text: string): string {
  return text
    .replace(/\[\[([^\]\n|]+)\|([^\]\n]+)\]\]/g, '$2')
    .replace(/\[\[([^\]\n]+)\]\]/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/[*_~]+/g, '')
    .replace(/\\([\\`*_[\]{}()#+\-.!>])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function slugifyHeading(text: string): string {
  const normalized = normalizeHeadingText(text).toLowerCase().normalize('NFKC')

  let slug = ''
  let needsDash = false
  for (const char of Array.from(normalized)) {
    const codePoint = char.codePointAt(0) ?? 0
    const isAsciiWord = (char >= 'a' && char <= 'z') || (char >= '0' && char <= '9')
    const isNonAsciiWord = codePoint > 127 && !PUNCTUATION_OR_SYMBOL_RE.test(char) && !/\s/.test(char)

    if (isAsciiWord || isNonAsciiWord) {
      if (needsDash && slug) slug += '-'
      slug += char
      needsDash = false
    } else {
      needsDash = true
    }
  }

  return slug || 'section'
}

export function createHeadingId(text: string, counts: HeadingCounts, prefix = ''): string {
  const base = `${prefix}${slugifyHeading(text)}`
  const count = counts[base] ?? 0
  counts[base] = count + 1
  return count === 0 ? base : `${base}-${count}`
}

export function extractMarkdownHeadings(markdown: string, prefix = ''): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  const counts: HeadingCounts = {}
  let fenceChar: '`' | '~' | null = null
  let fenceLength = 0
  let inHtmlComment = false

  const lines = markdown.split(/\r?\n/)
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]
    const fence = line.match(FENCE_RE)?.[1]
    if (fence) {
      const char = fence[0] as '`' | '~'
      if (!fenceChar) {
        fenceChar = char
        fenceLength = fence.length
        continue
      }
      if (char === fenceChar && fence.length >= fenceLength) {
        fenceChar = null
        fenceLength = 0
        continue
      }
    }

    if (fenceChar) continue
    if (inHtmlComment) {
      if (HTML_COMMENT_END_RE.test(line)) inHtmlComment = false
      continue
    }
    if (HTML_COMMENT_START_RE.test(line)) {
      if (!HTML_COMMENT_END_RE.test(line)) inHtmlComment = true
      continue
    }

    const match = line.match(HEADING_RE) || line.match(LIST_HEADING_RE)
    if (!match) continue

    const rawText = match[2].replace(/\s+#+\s*$/, '').trim()
    if (!rawText) continue

    const text = normalizeHeadingText(rawText)
    headings.push({
      id: createHeadingId(rawText, counts, prefix),
      depth: match[1].length,
      text: text || rawText,
      line: lineIndex,
    })
  }

  return headings
}
