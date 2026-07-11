import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/mermaid/render', () => ({
    renderMermaid: vi.fn(async (source: string) =>
        source.includes('BADSYNTAX')
            ? { ok: false as const, error: 'Parse error on line 2' }
            : { ok: true as const, svg: '<svg/>' },
    ),
}))
vi.mock('@/lib/api', () => ({ fetchCsResponse: vi.fn() }))

import { buildRenderRetryMessage, renderStatusBlock, validateRenderable } from './renderValidate'

describe('validateRenderable', () => {
    it('mermaid 坏语法 → ok:false 带引擎错误', async () => {
        const check = await validateRenderable('mermaid', 'graph TD\nBADSYNTAX')
        expect(check.ok).toBe(false)
        expect(check.error).toContain('Parse error')
    })

    it('mermaid 合法 → ok:true', async () => {
        expect((await validateRenderable('mermaid', 'graph TD\nA-->B')).ok).toBe(true)
    })

    it('空源码 → 失败（生成任务产物为空即异常）', async () => {
        expect((await validateRenderable('mermaid', '  ')).ok).toBe(false)
    })

    it('excalidraw 含修不动元素 → ok:false（坐标不可恢复）', async () => {
        const scene = JSON.stringify({
            type: 'excalidraw',
            elements: [{ id: 'a1', type: 'arrow', points: [[0, NaN]] }],
        })
        const check = await validateRenderable('excalidraw', scene)
        expect(check.ok).toBe(false)
        expect(check.error).toContain('unrecoverable')
    })

    it('excalidraw 可修复场景（绑定箭头缺 x/y）→ ok:true（normalize 兜住）', async () => {
        const scene = JSON.stringify({
            type: 'excalidraw',
            elements: [
                { id: 'r1', type: 'rectangle', x: 0, y: 0, width: 100, height: 50 },
                { id: 'a1', type: 'arrow', points: [[0, 0], [50, 0]], startBinding: { elementId: 'r1' } },
            ],
        })
        expect((await validateRenderable('excalidraw', scene)).ok).toBe(true)
    })

    it('drawio 非 mxXML → ok:false', async () => {
        expect((await validateRenderable('drawio', 'not xml at all')).ok).toBe(false)
    })

    it('markmap → unknown（渲染库宽容，不拦不误报）', async () => {
        expect((await validateRenderable('markmap', '# root')).ok).toBe('unknown')
    })
})

describe('renderStatusBlock（状态注入）', () => {
    it('失败态注入 FAILED 与错误', () => {
        const block = renderStatusBlock('mermaid', { ok: false, error: 'Parse error on line 2' })
        expect(block).toContain('[Canvas render status]')
        expect(block).toContain('FAILED')
        expect(block).toContain('Parse error')
    })

    it('ok 态注入简短确认', () => {
        expect(renderStatusBlock('mermaid', { ok: true })).toContain('last_check=ok')
    })

    it('unknown / 无检查不注入（不喂无依据信息）', () => {
        expect(renderStatusBlock('d2', { ok: 'unknown' })).toBe('')
        expect(renderStatusBlock('d2', null)).toBe('')
    })
})

describe('buildRenderRetryMessage（自愈喂回）', () => {
    it('携带引擎与错误，并要求完整修正源码', () => {
        const msg = buildRenderRetryMessage('mermaid', 'Parse error on line 2')
        expect(msg).toContain('[Render feedback]')
        expect(msg).toContain('mermaid')
        expect(msg).toContain('Parse error on line 2')
        expect(msg).toContain('complete corrected')
    })
})
