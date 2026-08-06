import { beforeEach, describe, expect, it, vi } from 'vitest'

const mermaidMock = vi.hoisted(() => ({
    initialize: vi.fn(),
    parse: vi.fn(),
    render: vi.fn(),
}))

vi.mock('mermaid', () => ({
    default: mermaidMock,
}))

import {
    __resetMermaidRendererForTests,
    renderMermaid,
    validateMermaid,
} from './render'

describe('Mermaid single render entrypoint', () => {
    beforeEach(() => {
        document.body.innerHTML = ''
        vi.clearAllMocks()
        __resetMermaidRendererForTests()
        mermaidMock.parse.mockResolvedValue(true)
        mermaidMock.render.mockResolvedValue({ svg: '<svg><text>ok</text></svg>' })
    })

    it('renders valid source through an offscreen host and sanitizes the SVG once', async () => {
        const result = await renderMermaid('graph TD; A-->B')

        expect(result.ok).toBe(true)
        if (result.ok) expect(result.svg).toContain('<svg')
        expect(mermaidMock.initialize).toHaveBeenCalledWith(expect.objectContaining({
            startOnLoad: false,
            securityLevel: 'strict',
            suppressErrorRendering: true,
            theme: 'default',
            fontFamily: 'inherit',
        }))
        expect(mermaidMock.render).toHaveBeenCalledWith(
            'cs-mmd-1',
            'graph TD; A-->B',
            expect.any(HTMLDivElement),
        )
        expect(mermaidMock.parse).not.toHaveBeenCalled()
        expect(document.body.children).toHaveLength(0)
    })

    it('returns an error result and cleans Mermaid body residue when render fails', async () => {
        mermaidMock.render.mockImplementationOnce(async (id: string) => {
            const leakedWrapper = document.createElement('div')
            leakedWrapper.id = `d${id}`
            document.body.appendChild(leakedWrapper)

            const leakedSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
            leakedSvg.setAttribute('aria-roledescription', 'error')
            document.body.appendChild(leakedSvg)

            throw new Error('Syntax error in text')
        })

        const result = await renderMermaid('graph TD;\n A -->')

        expect(result).toEqual({ ok: false, error: 'Syntax error in text' })
        expect(document.body.children).toHaveLength(0)
    })

    it('serializes concurrent renders and only re-initializes when the theme key changes', async () => {
        let activeRenders = 0
        let maxActiveRenders = 0
        mermaidMock.render.mockImplementation(async () => {
            activeRenders += 1
            maxActiveRenders = Math.max(maxActiveRenders, activeRenders)
            await new Promise((resolve) => setTimeout(resolve, 0))
            activeRenders -= 1
            return { svg: '<svg><text>ok</text></svg>' }
        })

        await Promise.all([
            renderMermaid('graph TD; A-->B', { theme: 'light' }),
            renderMermaid('sequenceDiagram\nA->>B: ok', { theme: 'light' }),
            renderMermaid('stateDiagram-v2\n[*] --> A', { theme: 'dark' }),
        ])

        expect(maxActiveRenders).toBe(1)
        expect(mermaidMock.initialize).toHaveBeenCalledTimes(2)
        expect(mermaidMock.initialize.mock.calls.map(([config]) => config.theme)).toEqual(['default', 'dark'])
        expect(document.body.children).toHaveLength(0)
    })

    it('uses parse only for validation', async () => {
        mermaidMock.parse
            .mockResolvedValueOnce(true)
            .mockRejectedValueOnce(new Error('Parse failed'))

        await expect(validateMermaid('graph TD; A-->B')).resolves.toEqual({ ok: true })
        await expect(validateMermaid('graph TD;\n A -->')).resolves.toEqual({
            ok: false,
            error: 'Parse failed',
        })

        expect(mermaidMock.parse).toHaveBeenCalledTimes(2)
        expect(mermaidMock.render).not.toHaveBeenCalled()
    })
})
