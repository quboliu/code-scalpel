import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'

it('renders editable matrix notation with accessible MathML', () => {
    const markdown = ['$$', String.raw`\begin{bmatrix}1 & 2\end{bmatrix}`, '$$'].join('\n')
    const { container } = render(<MarkdownView markdown={markdown} />)
    expect(container.querySelector('.katex-display annotation')?.textContent).toBe(String.raw`\begin{bmatrix}1 & 2\end{bmatrix}`)
})

describe('MarkdownView images', () => {
    it('renders standard markdown image links with lazy loading', () => {
        const { container } = render(
            <MarkdownView markdown="![Architecture](/mindcache-doc-assets/demo/architecture.png)" />
        )

        const image = container.querySelector('img')
        expect(image?.getAttribute('src')).toBe('/mindcache-doc-assets/demo/architecture.png')
        expect(image?.getAttribute('alt')).toBe('Architecture')
        expect(image?.getAttribute('loading')).toBe('lazy')
        expect(image?.className).toContain('markdown-image')
    })

    it('renders Obsidian image embeds and preserves width hints', () => {
        const { container } = render(
            <MarkdownView markdown="![[notes/assets/service-map.png|320]]" />
        )

        const image = container.querySelector('img')
        expect(image?.getAttribute('src')).toBe('notes/assets/service-map.png')
        expect(image?.getAttribute('alt')).toBe('service map')
        expect(image?.getAttribute('width')).toBe('320')
        expect(image?.getAttribute('data-obsidian-embed')).toBe('notes/assets/service-map.png')
    })

    it('does not render unsafe image protocols', () => {
        const { container } = render(
            <MarkdownView markdown="![bad](javascript:alert(1))" />
        )

        expect(container.querySelector('img')).toBeNull()
    })
})
