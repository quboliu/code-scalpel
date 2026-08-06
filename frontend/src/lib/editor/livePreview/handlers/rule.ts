/** Thematic break `---` / `***` / `___` -> an `<hr>`‑like rule. */
import type { SyntaxNodeRef } from '@lezer/common'
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'
import { HrWidget } from '../widgets'

export function horizontalRule(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const line = ctx.state.doc.lineAt(node.from)
  ctx.replace(line.from, line.to, Decoration.replace({ widget: new HrWidget() }))
}
