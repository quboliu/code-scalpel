import { describe, expect, it, vi } from 'vitest'

import {
    assertRenderableMermaidSvg,
    isMermaidErrorSvg,
    renderMermaidSafely,
} from './safe-render'

describe('Mermaid safe rendering', () => {
    it('detects Mermaid error SVG payloads', () => {
        expect(isMermaidErrorSvg('<svg><text>Syntax error in text</text><text>mermaid version 11.13.0</text></svg>')).toBe(true)
        expect(isMermaidErrorSvg('<svg aria-roledescription="error"><text>Parse failed</text></svg>')).toBe(true)
        expect(isMermaidErrorSvg('<svg><text>OK</text></svg>')).toBe(false)
    })

    it('throws before callers inject Mermaid error SVG into the DOM', () => {
        expect(() => assertRenderableMermaidSvg('<svg><text>mermaid version 11.13.0</text></svg>')).toThrow('Mermaid render failed')
    })

    it('parses before rendering and rejects error SVG returned by Mermaid render', async () => {
        const mermaid = {
            parse: vi.fn(async () => true),
            render: vi.fn(async () => ({
                svg: '<svg><text>Syntax error in text</text><text>mermaid version 11.13.0</text></svg>',
            })),
        }

        await expect(renderMermaidSafely(mermaid, 'probe', 'graph TD; A-->B')).rejects.toThrow('Mermaid render failed')
        expect(mermaid.parse).toHaveBeenCalledWith('graph TD; A-->B')
        expect(mermaid.render).toHaveBeenCalledWith('probe', 'graph TD; A-->B')
    })
})
