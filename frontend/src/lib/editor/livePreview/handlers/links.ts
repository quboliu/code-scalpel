/** Inline links `[t](u)`, images `![alt](u)`, and autolinks `<url>`. */
import type { SyntaxNodeRef } from '@lezer/common'
import { Decoration } from '@codemirror/view'
import type { LPBuilder } from '../context'
import { ImageWidget } from '../widgets'

const URL_IN_PARENS = /\]\(\s*<?([^>)\s]+)>?/
const IMAGE_RE = /^!\[([^\]]*)\]\(\s*<?([^>)\s]+)>?/

/** Style the visible link text; the brackets/url are hidden by `linkMark`/`url`. */
export function link(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const raw = ctx.text(node.from, node.to)
  const url = URL_IN_PARENS.exec(raw)?.[1]
  ctx.mark(node.from, node.to, 'cm-lp-link', url ? { 'data-href': url, title: url } : undefined)
  ctx.protect(node.from, node.to)
}

/** Hide `[`, `]`, `(`, `)` — but not when they belong to an image (fully replaced). */
export function linkMark(node: SyntaxNodeRef, ctx: LPBuilder): void {
  if (node.node.parent?.name === 'Image') return
  ctx.hide(node.from, node.to)
}

/** The destination url: hidden inside a link, styled when standalone. */
export function url(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const parent = node.node.parent?.name
  if (parent === 'Image') return // the whole image node is already replaced
  if (parent === 'Link') {
    ctx.hide(node.from, node.to)
    return
  }
  const u = ctx.text(node.from, node.to)
  ctx.mark(node.from, node.to, 'cm-lp-link', { 'data-href': u, title: u })
}

export function image(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const raw = ctx.text(node.from, node.to)
  const m = IMAGE_RE.exec(raw)
  ctx.protect(node.from, node.to)
  if (!m) return
  const [, alt, src] = m
  ctx.replace(node.from, node.to, Decoration.replace({ widget: new ImageWidget(src, alt) }))
}

/** `<https://…>` — style the inner url and hide the angle brackets. */
export function autolink(node: SyntaxNodeRef, ctx: LPBuilder): void {
  const raw = ctx.text(node.from, node.to)
  const inner = raw.replace(/^<|>$/g, '')
  ctx.mark(node.from, node.to, 'cm-lp-link', { 'data-href': inner, title: inner })
  ctx.protect(node.from, node.to)
  const active = ctx.isActive(node.from, node.to)
  if (raw.startsWith('<')) ctx.hide(node.from, node.from + 1, active)
  if (raw.endsWith('>')) ctx.hide(node.to - 1, node.to, active)
}
