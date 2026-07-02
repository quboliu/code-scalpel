/** Bold, italic, strikethrough — and hiding their delimiter marks. */
import type { SyntaxNodeRef } from '@lezer/common'
import type { LPBuilder } from '../context'

export function strong(node: SyntaxNodeRef, ctx: LPBuilder): void {
  ctx.mark(node.from, node.to, 'cm-lp-strong')
}

export function emphasis(node: SyntaxNodeRef, ctx: LPBuilder): void {
  ctx.mark(node.from, node.to, 'cm-lp-em')
}

export function strikethrough(node: SyntaxNodeRef, ctx: LPBuilder): void {
  ctx.mark(node.from, node.to, 'cm-lp-strike')
}

/** Hides `*` / `_` (Emphasis/StrongEmphasis) and `~~` (Strikethrough). */
export function delimiterMark(node: SyntaxNodeRef, ctx: LPBuilder): void {
  ctx.hide(node.from, node.to)
}
