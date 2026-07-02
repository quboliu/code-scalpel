/**
 * List markers. Handled entirely off the (always present) `ListMark` node so
 * task lists work even when the GFM task extension is not enabled:
 *
 *   - unordered `-`/`*`/`+`  -> a styled bullet `•`
 *   - ordered   `1.`/`2)`    -> left as source (just styled via theme)
 *   - task      `- [ ]`/`[x]`-> the bullet is hidden and `[ ]` becomes a checkbox
 */
import type { SyntaxNodeRef } from '@lezer/common'
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'
import { BulletWidget, CheckboxWidget } from '../widgets'

const TASK_RE = /^(\s*)\[([ xX])\]/

export function listMark(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const line = ctx.state.doc.lineAt(node.from)
  const rest = line.text.slice(node.to - line.from)

  const task = TASK_RE.exec(rest)
  if (task) {
    const checked = task[2] !== ' '
    const boxFrom = node.to + task[1].length
    const boxTo = boxFrom + 3
    const active = ctx.isActive(line.from, line.to)
    ctx.hide(node.from, node.to, active) // hide the bullet, the checkbox stands in
    ctx.replace(boxFrom, boxTo, Decoration.replace({ widget: new CheckboxWidget(checked) }), active)
    if (checked && boxTo < line.to) {
      ctx.mark(boxTo, line.to, 'cm-lp-task-done')
    }
    return
  }

  const marker = ctx.text(node.from, node.to)
  if (/^[-*+]$/.test(marker)) {
    ctx.replace(node.from, node.to, Decoration.replace({ widget: new BulletWidget() }))
  }
  // ordered markers keep their number (styled by the theme)
}
