/* Ported verbatim from code-scalpel's
   src/components/doc-collection/markdown-scroll-sync.ts — the outline's
   active-heading detection + smooth scroll-into-container helpers. */

import type { MarkdownHeading } from './markdownHeadings'

export const MARKDOWN_OUTLINE_SCROLL_OFFSET = 24
const MARKDOWN_OUTLINE_ACTIVE_TOLERANCE = 2

interface MarkdownHeadingScrollOptions {
  offset?: number
  behavior?: ScrollBehavior
}

export function findMarkdownHeadingElement(container: HTMLElement, id: string) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    const scoped = container.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
    if (scoped) return scoped
  }
  return Array.from(container.querySelectorAll<HTMLElement>('[id]')).find((element) => element.id === id) || null
}

function getMarkdownHeadingScrollTop(container: HTMLElement, target: HTMLElement) {
  return target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
}

export function findActiveMarkdownHeading(headings: MarkdownHeading[], container: HTMLElement, offset = MARKDOWN_OUTLINE_SCROLL_OFFSET) {
  if (headings.length === 0) return ''

  const canScroll = container.scrollHeight > container.clientHeight + MARKDOWN_OUTLINE_ACTIVE_TOLERANCE
  const isAtBottom = canScroll && container.scrollHeight - container.scrollTop <= container.clientHeight + MARKDOWN_OUTLINE_ACTIVE_TOLERANCE
  const markerScrollTop = isAtBottom ? container.scrollTop + container.clientHeight : container.scrollTop + offset
  let current = headings[0]?.id || ''

  for (const heading of headings) {
    const element = findMarkdownHeadingElement(container, heading.id)
    if (!element) continue
    if (getMarkdownHeadingScrollTop(container, element) <= markerScrollTop + MARKDOWN_OUTLINE_ACTIVE_TOLERANCE) current = heading.id
    else break
  }

  return current
}

export function scrollMarkdownHeadingIntoContainer(
  container: HTMLElement,
  target: HTMLElement,
  options: MarkdownHeadingScrollOptions = {},
) {
  const { offset = MARKDOWN_OUTLINE_SCROLL_OFFSET, behavior = 'auto' } = options
  const nextTop = getMarkdownHeadingScrollTop(container, target) - offset
  container.scrollTo({ top: Math.max(0, nextTop), behavior })
}
