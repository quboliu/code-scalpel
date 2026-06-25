import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'

describe('MarkdownView heading anchors', () => {
    it('renders the same heading ids as the outline extractor', () => {
        const markdown = [
            '# [[Target|Label]]',
            '## **Core** `API` [Guide](https://example.com)',
            '## 介绍 ![示例](img.png)',
            '## 介绍 ![示例](img.png)',
            '```go',
            '# hidden code comment',
            '```',
        ].join('\n')
        const prefix = 'pc-'
        const expectedIds = extractMarkdownHeadings(markdown, prefix).map((heading) => heading.id)
        const { container } = render(
            <MarkdownView markdown={markdown} headingAnchors headingIdPrefix={prefix} />
        )

        const actualIds = Array.from(container.querySelectorAll('h1,h2,h3,h4,h5,h6'))
            .map((heading) => heading.id)

        expect(actualIds).toEqual(expectedIds)
        expect(actualIds).toEqual([
            'pc-label',
            'pc-core-api-guide',
            'pc-介绍-示例',
            'pc-介绍-示例-1',
        ])
    })
})
