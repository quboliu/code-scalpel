import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    findActiveMarkdownHeading,
    findMarkdownHeadingElement,
    scrollMarkdownHeadingIntoContainer,
} from '@/components/doc-collection/markdown-scroll-sync'

function mockRect(element: HTMLElement, top: number) {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
        top,
        bottom: top,
        left: 0,
        right: 0,
        width: 0,
        height: 0,
        x: 0,
        y: top,
        toJSON: () => ({}),
    } as DOMRect)
}

describe('markdown scroll sync helpers', () => {
    afterEach(() => {
        document.body.innerHTML = ''
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('looks up headings inside the current markdown scroll container', () => {
        document.body.innerHTML = [
            '<h2 id="duplicate-heading">Outside document</h2>',
            '<div id="container"><h2 id="duplicate-heading">Inside document</h2></div>',
        ].join('')

        const container = document.getElementById('container') as HTMLElement
        const inside = container.querySelector('h2') as HTMLElement

        expect(findMarkdownHeadingElement(container, 'duplicate-heading')).toBe(inside)
    })

    it('keeps the clicked heading active across sub-pixel layout rounding', () => {
        document.body.innerHTML = [
            '<div id="container">',
            '  <h1 id="first">First</h1>',
            '  <h2 id="second">Second</h2>',
            '</div>',
        ].join('')

        const container = document.getElementById('container') as HTMLElement
        const first = document.getElementById('first') as HTMLElement
        const second = document.getElementById('second') as HTMLElement

        container.scrollTop = 0
        mockRect(container, 100)
        mockRect(first, 100)
        mockRect(second, 124.2)

        expect(findActiveMarkdownHeading([
            { id: 'first', text: 'First', depth: 1 },
            { id: 'second', text: 'Second', depth: 2 },
        ], container)).toBe('second')
    })

    it('keeps the last reachable heading active at the bottom of the document', () => {
        document.body.innerHTML = [
            '<div id="container">',
            '  <h2 id="previous">Previous</h2>',
            '  <h2 id="last">Last</h2>',
            '</div>',
        ].join('')

        const container = document.getElementById('container') as HTMLElement
        const previous = document.getElementById('previous') as HTMLElement
        const last = document.getElementById('last') as HTMLElement

        Object.defineProperty(container, 'clientHeight', { configurable: true, value: 100 })
        Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 500 })
        container.scrollTop = 400
        mockRect(container, 100)
        mockRect(previous, 110)
        mockRect(last, 134.625)

        expect(findActiveMarkdownHeading([
            { id: 'previous', text: 'Previous', depth: 2 },
            { id: 'last', text: 'Last', depth: 2 },
        ], container)).toBe('last')
    })

    it('scrolls the target heading to the shared outline offset', () => {
        document.body.innerHTML = '<div id="container"><h2 id="target">Target</h2></div>'

        const container = document.getElementById('container') as HTMLElement
        const target = document.getElementById('target') as HTMLElement
        const scrollTo = vi.fn((optionsOrX?: ScrollToOptions | number, y?: number) => {
            const top = typeof optionsOrX === 'number' ? y : optionsOrX?.top
            container.scrollTop = Number(top)
        })

        container.scrollTop = 100
        container.scrollTo = scrollTo as unknown as typeof container.scrollTo
        mockRect(container, 200)
        mockRect(target, 500)

        scrollMarkdownHeadingIntoContainer(container, target)

        expect(scrollTo).toHaveBeenCalledWith({ top: 376, behavior: 'auto' })
        expect(container.scrollTop).toBe(376)
    })

    it('supports smooth outline jumps without changing the target calculation', () => {
        document.body.innerHTML = '<div id="container"><h2 id="target">Target</h2></div>'

        const container = document.getElementById('container') as HTMLElement
        const target = document.getElementById('target') as HTMLElement
        const scrollTo = vi.fn()

        container.scrollTop = 100
        container.scrollTo = scrollTo as unknown as typeof container.scrollTo
        mockRect(container, 200)
        mockRect(target, 500)

        scrollMarkdownHeadingIntoContainer(container, target, { behavior: 'smooth' })

        expect(scrollTo).toHaveBeenCalledWith({ top: 376, behavior: 'smooth' })
    })

    it('keeps smooth behavior when matchMedia reports no reduced-motion preference', () => {
        document.body.innerHTML = '<div id="container"><h2 id="target">Target</h2></div>'

        const matchMedia = vi.fn((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }))
        vi.stubGlobal('matchMedia', matchMedia)

        const container = document.getElementById('container') as HTMLElement
        const target = document.getElementById('target') as HTMLElement
        const scrollTo = vi.fn()

        container.scrollTop = 100
        container.scrollTo = scrollTo as unknown as typeof container.scrollTo
        mockRect(container, 200)
        mockRect(target, 500)

        scrollMarkdownHeadingIntoContainer(container, target, { behavior: 'smooth' })

        expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
        expect(scrollTo).toHaveBeenCalledWith({ top: 376, behavior: 'smooth' })
    })

    it('downgrades smooth to auto when the user prefers reduced motion', () => {
        document.body.innerHTML = '<div id="container"><h2 id="target">Target</h2></div>'

        const matchMedia = vi.fn((query: string) => ({
            matches: query === '(prefers-reduced-motion: reduce)',
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }))
        vi.stubGlobal('matchMedia', matchMedia)

        const container = document.getElementById('container') as HTMLElement
        const target = document.getElementById('target') as HTMLElement
        const scrollTo = vi.fn()

        container.scrollTop = 100
        container.scrollTo = scrollTo as unknown as typeof container.scrollTo
        mockRect(container, 200)
        mockRect(target, 500)

        scrollMarkdownHeadingIntoContainer(container, target, { behavior: 'smooth' })

        // reduced-motion 命中：即时定位，滚动目标计算不变
        expect(scrollTo).toHaveBeenCalledWith({ top: 376, behavior: 'auto' })
    })
})
