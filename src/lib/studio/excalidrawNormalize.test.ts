import { describe, expect, it } from 'vitest'
import { normalizeExcalidrawElements } from './excalidrawNormalize'

/* 真缺陷回归钉（postgresql 索引架构图一例）：LLM 生成的绑定箭头全部缺 x/y，
   官方 convert 照单全收 → 视口 NaN → 画布崩空白 + 缩放 NaN%。 */

const rect = (id: string, x: number, y: number) => ({
    id, type: 'rectangle', x, y, width: 160, height: 60, angle: 0,
})

describe('normalizeExcalidrawElements', () => {
    it('绑定箭头缺 x/y：从 startBinding 目标元素中心推导（真缺陷形状）', () => {
        const arrow = {
            id: 'a1', type: 'arrow', width: 100, height: 0, angle: 0,
            points: [[0.5, 0], [99.5, 0]],
            startBinding: { elementId: 'r1', focus: 0, gap: null },
            endBinding: { elementId: 'r2', focus: 0, gap: null },
        }
        const { elements, repaired, dropped } = normalizeExcalidrawElements([rect('r1', 100, 200), rect('r2', 400, 200), arrow])
        expect(dropped).toBe(0)
        expect(repaired).toBe(1)
        const fixed = elements.find((el) => el.id === 'a1')!
        expect(fixed.x).toBe(180) // r1 中心 x = 100 + 160/2
        expect(fixed.y).toBe(230) // r1 中心 y = 200 + 60/2
        // gap: null 必须清除（另一个 NaN 源）
        expect('gap' in (fixed.startBinding as Record<string, unknown>)).toBe(false)
    })

    it('skeleton 语法（start.id）同样可推导', () => {
        const arrow = { id: 'a1', type: 'arrow', points: [[0, 0], [50, 50]], start: { id: 'r1' }, end: { id: 'r2' } }
        const { elements, dropped } = normalizeExcalidrawElements([rect('r1', 0, 0), rect('r2', 300, 300), arrow])
        expect(dropped).toBe(0)
        const fixed = elements.find((el) => el.id === 'a1')!
        expect(fixed.x).toBe(80)
        expect(fixed.width).toBe(50) // points 包围盒
        expect(fixed.height).toBe(50)
    })

    it('箭头缺坐标且 points 非法：丢弃保画布', () => {
        const arrow = { id: 'a1', type: 'arrow', points: [[0, NaN], [null, 3]] }
        const { elements, dropped } = normalizeExcalidrawElements([rect('r1', 0, 0), arrow])
        expect(dropped).toBe(1)
        expect(elements.find((el) => el.id === 'a1')).toBeUndefined()
    })

    it('非箭头元素缺坐标：置 0 兜底（可见可修，不丢内容）', () => {
        const text = { id: 't1', type: 'text', text: '孤儿文本' }
        const { elements, repaired } = normalizeExcalidrawElements([text])
        expect(repaired).toBe(1)
        const fixed = elements.find((el) => el.id === 't1')!
        expect(fixed.x).toBe(0)
        expect(fixed.width).toBe(100)
    })

    it('bound text（containerId 定位）骨架合法，原样保留', () => {
        const bound = { id: 't1', type: 'text', containerId: 'r1', text: '标签' }
        const { elements, repaired } = normalizeExcalidrawElements([rect('r1', 0, 0), bound])
        expect(repaired).toBe(0)
        expect(elements.find((el) => el.id === 't1')).toEqual(bound)
    })

    it('坐标齐全的场景零改动', () => {
        const scene = [rect('r1', 0, 0), rect('r2', 100, 100)]
        const { elements, repaired, dropped } = normalizeExcalidrawElements(scene)
        expect(repaired + dropped).toBe(0)
        expect(elements).toHaveLength(2)
    })
})
