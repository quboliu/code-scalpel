/**
 * Blockquotes and Obsidian‑style callouts.
 *
 *   > a quote                      -> left border + muted text
 *   > [!warning] Heads up          -> coloured callout block with icon + title
 *
 * Supported callout kinds map onto a small palette; unknown kinds fall back to
 * `note`.
 */
import type { SyntaxNodeRef } from '@lezer/common'
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'
import { CalloutTitleWidget } from '../widgets'

const CALLOUT_RE = /^(?:\s*>\s?)+\[!(\w+)\]([+-]?)\s*(.*)$/

/** Normalise the many Obsidian aliases down to our 6 palette colours. */
function kindOf(raw: string): string {
  const k = raw.toLowerCase()
  if (['tip', 'hint', 'important'].includes(k)) return 'tip'
  if (['warning', 'caution', 'attention'].includes(k)) return 'warning'
  if (['danger', 'error', 'bug', 'failure', 'fail', 'missing'].includes(k)) return 'danger'
  if (['success', 'check', 'done'].includes(k)) return 'success'
  if (['info', 'todo'].includes(k)) return 'info'
  return 'note'
}

export function blockquote(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const doc = ctx.state.doc
  const from = node.from
  const to = Math.min(node.to, doc.length)
  const active = ctx.isActive(from, to)
  const startLine = doc.lineAt(from)
  const endLine = doc.lineAt(to)

  const callout = CALLOUT_RE.exec(startLine.text)
  const kind = callout ? kindOf(callout[1]) : null

  for (let n = startLine.number; n <= endLine.number; n++) {
    const l = doc.line(n)
    const cls = kind
      ? `cm-lp-callout cm-lp-callout-${kind}` +
        (n === startLine.number ? ' cm-lp-callout-head' : '')
      : 'cm-lp-quote'
    ctx.addLine(l.from, Decoration.line({ class: cls }))
  }

  if (callout && kind) {
    const tokenIdx = startLine.text.indexOf('[!')
    const closeIdx = startLine.text.indexOf(']', tokenIdx)
    if (tokenIdx >= 0 && closeIdx >= 0) {
      const tokenFrom = startLine.from + tokenIdx
      // also swallow the optional fold sign `+`/`-` right after `]`
      const foldLen = callout[2] ? 1 : 0
      const tokenTo = startLine.from + closeIdx + 1 + foldLen
      const title = callout[3] ?? ''
      ctx.replace(
        tokenFrom,
        tokenTo,
        Decoration.replace({ widget: new CalloutTitleWidget(kind, title) }),
        active,
      )
      // the raw title text lives inside the widget now — hide the duplicate
      if (title && tokenTo < startLine.to) ctx.hide(tokenTo, startLine.to, active)
    }
  }
}

/** Hide each `>` marker (and one trailing space) on inactive lines. */
export function quoteMark(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const line = ctx.state.doc.lineAt(node.to)
  const nextIsSpace = line.text[node.to - line.from] === ' '
  ctx.hide(node.from, node.to + (nextIsSpace ? 1 : 0))
}
