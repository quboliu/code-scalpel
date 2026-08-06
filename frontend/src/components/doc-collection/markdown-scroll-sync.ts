import type { MarkdownHeading } from './markdown-headings'

export const MARKDOWN_OUTLINE_SCROLL_OFFSET = 24
const MARKDOWN_OUTLINE_ACTIVE_TOLERANCE = 2

interface MarkdownHeadingScrollOptions {
    offset?: number
    behavior?: ScrollBehavior
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

// 本地只读查询 reduced-motion 偏好：SSR（无 window）、无 matchMedia 的环境
// （jsdom、旧 WebView）安全回退 false（语义等同"无偏好"）。不写全局、不打桩。
function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia(REDUCED_MOTION_QUERY).matches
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
    // 调用方请求 smooth 时尊重 reduced-motion：命中偏好则退化为即时定位。
    const safeBehavior = behavior === 'smooth' && prefersReducedMotion() ? 'auto' : behavior
    const nextTop = getMarkdownHeadingScrollTop(container, target) - offset
    container.scrollTo({ top: Math.max(0, nextTop), behavior: safeBehavior })
}
