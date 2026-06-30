import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MarkdownOutline } from '@/components/doc-collection/MarkdownOutline'

describe('MarkdownOutline', () => {
    it('renders shared outline styling, active state, and heading depth indentation', () => {
        const { container } = render(
            <MarkdownOutline
                headings={[
                    { id: 'h1', text: '一、概念溯源', depth: 1 },
                    { id: 'h2', text: '1.1 术语的诞生时间线', depth: 2 },
                ]}
                activeHeadingId="h2"
                onJump={vi.fn()}
            />
        )

        const root = container.querySelector('.markdown-outline-surface')
        const links = container.querySelectorAll('.markdown-outline-link')

        expect(root).toBeTruthy()
        expect(links).toHaveLength(2)
        expect(links[1].className).toContain('markdown-outline-link-active')
        expect((links[1] as HTMLElement).style.getPropertyValue('--markdown-outline-indent')).toBe('18px')
    })
})
