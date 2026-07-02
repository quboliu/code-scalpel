/**
 * Regex pass for constructs that the standard Lezer markdown tree does not
 * model: highlight `==`, tags `#tag`, wikilinks `[[…]]`, footnotes `[^1]`,
 * comments `%%…%%`, bare URLs, and `$…$` / single‑line `$$…$$` math.
 *
 * Runs after the tree pass so it can respect `protect()`ed ranges (code spans,
 * links, images…) and never decorate inside them. Multi‑line `$$` blocks and
 * tables are produced by the block StateField, not here.
 */
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'
import { MathWidget, WikilinkWidget } from '../widgets'

type Span = [number, number]

const DISPLAY_MATH = /\$\$([^\n]+?)\$\$/g
const INLINE_MATH = /\$([^\s$][^$\n]*?)\$/g
const WIKILINK = /\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g
const FOOTNOTE = /\[\^([^\]\n]+)\]/g
const HIGHLIGHT = /==([^=\n]+)==/g
const COMMENT = /%%([^\n]*?)%%/g
const TAG = /(^|[\s(>])#([\w/-]+)/g
const BARE_URL = /(^|[\s(<])(https?:\/\/[^\s)<>\]]+)/g

export function runInline(ctx: LPBuilder): void {
  const doc = ctx.state.doc
  const seen = new Set<number>()
  for (const { from, to } of ctx.view.visibleRanges) {
    const first = doc.lineAt(from).number
    const last = doc.lineAt(to).number
    for (let n = first; n <= last; n++) {
      if (seen.has(n)) continue
      seen.add(n)
      const line = doc.line(n)
      processLine(ctx, line.from, line.text)
    }
  }
}

function processLine(ctx: LPBuilder, base: number, text: string): void {
  // Fully inside a protected block (e.g. fenced code)? skip the whole line.
  if (ctx.isProtected(base, base + text.length)) return

  const taken: Span[] = []
  const free = (a: number, b: number): boolean =>
    !ctx.isProtected(a, b) && taken.every(([x, y]) => b <= x || a >= y)
  const claim = (a: number, b: number): void => {
    taken.push([a, b])
  }

  // ── math (most specific first) ──
  for (const m of text.matchAll(DISPLAY_MATH)) {
    const a = base + m.index!
    const b = a + m[0].length
    if (!free(a, b)) continue
    claim(a, b)
    ctx.replace(a, b, Decoration.replace({ widget: new MathWidget(m[1].trim(), true) }))
  }
  for (const m of text.matchAll(INLINE_MATH)) {
    const a = base + m.index!
    const b = a + m[0].length
    if (!free(a, b)) continue
    claim(a, b)
    ctx.replace(a, b, Decoration.replace({ widget: new MathWidget(m[1].trim(), false) }))
  }

  // ── wikilinks ──
  for (const m of text.matchAll(WIKILINK)) {
    const a = base + m.index!
    const b = a + m[0].length
    if (!free(a, b)) continue
    claim(a, b)
    const target = m[1].trim()
    const label = (m[2] ?? m[1]).trim()
    ctx.replace(a, b, Decoration.replace({ widget: new WikilinkWidget(target, label) }))
  }

  // ── footnote references ──
  for (const m of text.matchAll(FOOTNOTE)) {
    const a = base + m.index!
    const b = a + m[0].length
    if (!free(a, b)) continue
    claim(a, b)
    ctx.mark(a, b, 'cm-lp-footnote')
  }

  // ── highlight ==text== ──
  for (const m of text.matchAll(HIGHLIGHT)) {
    const a = base + m.index!
    const b = a + m[0].length
    if (!free(a, b)) continue
    claim(a, b)
    ctx.mark(a + 2, b - 2, 'cm-lp-mark')
    const active = ctx.isActive(a, b)
    ctx.hide(a, a + 2, active)
    ctx.hide(b - 2, b, active)
  }

  // ── comments %%…%% (dimmed) ──
  for (const m of text.matchAll(COMMENT)) {
    const a = base + m.index!
    const b = a + m[0].length
    if (!free(a, b)) continue
    claim(a, b)
    ctx.mark(a, b, 'cm-lp-comment')
  }

  // ── tags #tag ──
  for (const m of text.matchAll(TAG)) {
    const tagStart = base + m.index! + m[1].length
    const tagEnd = tagStart + 1 + m[2].length
    if (!/[a-zA-Z_/-]/.test(m[2])) continue // reject purely numeric tags
    if (!free(tagStart, tagEnd)) continue
    claim(tagStart, tagEnd)
    ctx.mark(tagStart, tagEnd, 'cm-lp-tag')
  }

  // ── bare URLs ──
  for (const m of text.matchAll(BARE_URL)) {
    const a = base + m.index! + m[1].length
    const b = a + m[2].length
    if (!free(a, b)) continue
    claim(a, b)
    ctx.mark(a, b, 'cm-lp-link', { 'data-href': m[2], title: m[2] })
  }
}
