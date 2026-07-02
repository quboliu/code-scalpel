/** Headings: ATX (`#`..`######`) and Setext. */
import type { SyntaxNodeRef } from '@lezer/common'
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'

function level(name: string): number {
  if (name.startsWith('ATXHeading')) return Number(name.slice(-1)) || 0
  if (name === 'SetextHeading1') return 1
  if (name === 'SetextHeading2') return 2
  return 0
}

/** Style the heading line. The font size/weight stays even on the caret line. */
export function heading(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const lv = level(node.name)
  if (!lv) return
  const line = ctx.state.doc.lineAt(node.from)
  ctx.addLine(line.from, Decoration.line({ class: `cm-lp-h cm-lp-h${lv}` }))
}

/** Hide the leading `#`s (plus their trailing space) — and the Setext underline. */
export function headerMark(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const line = ctx.state.doc.lineAt(node.to)
  const after = line.text.slice(node.to - line.from)
  const spaces = /^\s+/.exec(after)?.[0].length ?? 0
  ctx.hide(node.from, node.to + spaces)
}
