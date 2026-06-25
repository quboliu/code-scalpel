import { describe, expect, it } from 'vitest'
import { createHeadingId, extractMarkdownHeadings, normalizeHeadingText, slugifyHeading } from '@/components/doc-collection/markdown-headings'

describe('markdown heading helpers', () => {
    it('extracts ATX headings and skips fenced code blocks', () => {
        const headings = extractMarkdownHeadings([
            '# Overview',
            '',
            '```go',
            '# comment',
            '```',
            '## Details',
        ].join('\n'), 'pc-')

        expect(headings).toEqual([
            { id: 'pc-overview', depth: 1, text: 'Overview' },
            { id: 'pc-details', depth: 2, text: 'Details' },
        ])
    })

    it('deduplicates repeated headings with stable suffixes', () => {
        const counts: Record<string, number> = {}

        expect(createHeadingId('API', counts, 'pc-')).toBe('pc-api')
        expect(createHeadingId('API', counts, 'pc-')).toBe('pc-api-1')
        expect(createHeadingId('API', counts, 'pc-')).toBe('pc-api-2')
    })

    it('normalizes markdown formatting before slugging', () => {
        expect(normalizeHeadingText('**Core** `API` [Guide](https://example.com)')).toBe('Core API Guide')
        expect(slugifyHeading('**Core** `API` [Guide](https://example.com)')).toBe('core-api-guide')
        expect(normalizeHeadingText('[[Raw Target|Display Title]]')).toBe('Display Title')
        expect(slugifyHeading('介绍 ![示例](img.png)')).toBe('介绍-示例')
    })

    it('keeps CJK heading text addressable', () => {
        expect(slugifyHeading('核心 架构')).toBe('核心-架构')
        expect(slugifyHeading('核心「架构」😊')).toBe('核心-架构')
    })

    it('skips HTML comment blocks and supports list item headings', () => {
        const headings = extractMarkdownHeadings([
            '<!--',
            '## Hidden',
            '-->',
            '- ## Visible',
            '## Visible',
        ].join('\n'))

        expect(headings).toEqual([
            { id: 'visible', depth: 2, text: 'Visible' },
            { id: 'visible-1', depth: 2, text: 'Visible' },
        ])
    })
})
