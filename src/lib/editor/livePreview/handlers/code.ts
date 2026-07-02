/** Inline code, fenced code blocks, and indented code blocks. */
import type { SyntaxNodeRef } from '@lezer/common'
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'
import { LangPillWidget } from '../widgets'

const FENCE_RE = /^(\s*)(`{3,}|~{3,})(.*)$/
const FENCE_CLOSE_RE = /^\s*(`{3,}|~{3,})\s*$/

export function inlineCode(node: SyntaxNodeRef, ctx: LPBuilder): void {
  ctx.mark(node.from, node.to, 'cm-lp-code')
  ctx.protect(node.from, node.to)
}

/** Hide back‑ticks of *inline* code only; fence back‑ticks are handled below. */
export function codeMark(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const parent = node.node.parent?.name
  if (parent === 'FencedCode' || parent === 'CodeBlock') return
  ctx.hide(node.from, node.to)
}

export function fencedCode(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const doc = ctx.state.doc
  const from = node.from
  const to = Math.min(node.to, doc.length)
  const active = ctx.isActive(from, to)
  ctx.protect(from, to)

  const startLine = doc.lineAt(from)
  let endLine = doc.lineAt(to)
  // `node.to` may land at the start of the line *after* the closing fence.
  if (!FENCE_CLOSE_RE.test(endLine.text) && endLine.number > startLine.number) {
    const prev = doc.line(endLine.number - 1)
    if (FENCE_CLOSE_RE.test(prev.text)) endLine = prev
  }

  // Background + monospace for every line of the block.
  for (let n = startLine.number; n <= endLine.number; n++) {
    const l = doc.line(n)
    const cls =
      n === startLine.number ? 'cm-lp-cb cm-lp-cb-first'
      : n === endLine.number ? 'cm-lp-cb cm-lp-cb-last'
      : 'cm-lp-cb'
    ctx.addLine(l.from, Decoration.line({ class: cls }))
  }

  // Opening fence -> language pill.
  const m = FENCE_RE.exec(startLine.text)
  if (m && !active) {
    const fenceStart = startLine.from + m[1].length
    const fenceEnd = fenceStart + m[2].length + m[3].length
    const lang = m[3].trim().split(/\s+/)[0]
    ctx.replace(fenceStart, fenceEnd, Decoration.replace({ widget: new LangPillWidget(lang) }), active)
  }

  // Closing fence -> hidden.
  if (endLine.number > startLine.number) {
    const cm = FENCE_CLOSE_RE.exec(endLine.text)
    if (cm) {
      const indent = /^\s*/.exec(endLine.text)?.[0].length ?? 0
      ctx.hide(endLine.from + indent, endLine.to, active)
    }
  }
}

/** Indented (4‑space) code blocks: just a subtle background. */
export function indentedCode(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const doc = ctx.state.doc
  const startLine = doc.lineAt(node.from)
  const endLine = doc.lineAt(Math.min(node.to, doc.length))
  ctx.protect(node.from, node.to)
  for (let n = startLine.number; n <= endLine.number; n++) {
    ctx.addLine(doc.line(n).from, Decoration.line({ class: 'cm-lp-cb' }))
  }
}
