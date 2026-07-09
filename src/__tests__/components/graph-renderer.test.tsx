import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { GraphRenderer } from '@/components/graph-renderer'
import { __resetMermaidRendererForTests } from '@/lib/mermaid/render'

const mermaidMockState = vi.hoisted(() => ({
    renderMode: 'ok' as 'ok' | 'throw',
    initialize: vi.fn(),
}))

vi.mock('mermaid', () => ({
    default: {
        initialize: mermaidMockState.initialize,
        parse: vi.fn(async (source: string) => {
            if (source.includes('bad diagram')) {
                throw new Error('Syntax error in text\nmermaid version 11.13.0')
            }
            return true
        }),
        render: vi.fn(async () => {
            if (mermaidMockState.renderMode === 'throw') {
                throw new Error('Syntax error in text\nmermaid version 11.13.0')
            }
            return { svg: '<svg><text>ok</text></svg>' }
        }),
    },
}))

describe('GraphRenderer', () => {
    afterEach(() => {
        mermaidMockState.renderMode = 'ok'
        mermaidMockState.initialize.mockClear()
        __resetMermaidRendererForTests()
        document.body.innerHTML = ''
        vi.useRealTimers()
    })

    it('uses static preview mode without internal scrolling or pointer interaction', () => {
        const { container } = render(
            <GraphRenderer engine="mermaid" source="" interactionMode="static" />
        )

        const renderer = container.firstElementChild
        expect(renderer).not.toBeNull()
        expect(renderer?.className).toContain('overflow-hidden')
        expect(renderer?.className).toContain('pointer-events-none')
        expect(renderer?.className).not.toContain('overflow-auto')
        expect(screen.getByText('No preview')).toBeTruthy()
    })

    it('does not show No preview while a non-empty diagram is waiting to render', () => {
        vi.useFakeTimers()

        const { container } = render(
            <GraphRenderer engine="mermaid" source="graph TD; A-->B" debounceMs={300} />
        )

        expect(screen.queryByText('No preview')).toBeNull()
        expect(container.querySelector('.animate-spin')).toBeTruthy()
    })

    it('hides raw Mermaid parser text in summary error mode', async () => {
        mermaidMockState.renderMode = 'throw'
        render(
            <GraphRenderer
                engine="mermaid"
                source="bad diagram"
                interactionMode="static"
                errorMode="summary"
            />
        )

        expect(await screen.findByText('Diagram preview unavailable.')).toBeTruthy()
        expect(screen.queryByText(/Syntax error in text/)).toBeNull()
        expect(screen.queryByText(/mermaid version 11\.13\.0/)).toBeNull()
    })

    it('initializes Mermaid with suppressed error rendering before rendering', async () => {
        const { container } = render(
            <GraphRenderer
                engine="mermaid"
                source="graph TD; A-->B"
                interactionMode="static"
                errorMode="summary"
            />
        )

        await waitFor(() => expect(container.querySelector('svg')).toBeTruthy())
        expect(mermaidMockState.initialize).toHaveBeenCalledWith(expect.objectContaining({
            suppressErrorRendering: true,
            securityLevel: 'strict',
        }))
    })

    it('keeps raw Mermaid parser text in details error mode', async () => {
        mermaidMockState.renderMode = 'throw'
        render(
            <GraphRenderer
                engine="mermaid"
                source="bad diagram"
                interactionMode="static"
            />
        )

        await waitFor(() => {
            expect(screen.getByText(/Syntax error in text/)).toBeTruthy()
        })
    })
})
