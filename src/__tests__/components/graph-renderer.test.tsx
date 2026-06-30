import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { GraphRenderer } from '@/components/graph-renderer'

vi.mock('mermaid', () => ({
    default: {
        initialize: vi.fn(),
        parse: vi.fn(async (source: string) => {
            if (source.includes('bad diagram')) {
                throw new Error('Syntax error in text\nmermaid version 11.13.0')
            }
            return true
        }),
        render: vi.fn(async () => ({ svg: '<svg><text>ok</text></svg>' })),
    },
}))

describe('GraphRenderer', () => {
    afterEach(() => {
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

    it('keeps raw Mermaid parser text in details error mode', async () => {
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
