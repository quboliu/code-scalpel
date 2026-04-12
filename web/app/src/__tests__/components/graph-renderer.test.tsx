import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { GraphRenderer } from '@/components/graph-renderer'

describe('GraphRenderer', () => {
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
})
