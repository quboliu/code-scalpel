import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Donut } from '@/components/viz/Donut'

const data = [
    { label: 'TypeScript', value: 3, color: '#2a78d6' },
    { label: 'Go', value: 2, color: '#1baf7a' },
    { label: 'Rust', value: 1, color: '#eda100' },
]

describe('Donut 可访问名', () => {
    it('有 centerLabel 时：可访问名包含标签、总量与每项 label/value/百分比', () => {
        render(<Donut data={data} centerLabel="语言" />)

        const label = screen.getByRole('img').getAttribute('aria-label') ?? ''
        expect(label).toContain('语言: 6')
        expect(label).toContain('TypeScript: 3 (50%)')
        expect(label).toContain('Go: 2 (33%)')
        expect(label).toContain('Rust: 1 (17%)')

        // 视觉不倒退：中心合计与 centerLabel 文本仍在
        expect(screen.getByText('语言')).toBeTruthy()
        expect(screen.getByText('6')).toBeTruthy()
    })

    it('centerLabel 缺失时仍有完整可访问名（无硬编码英文兜底词）', () => {
        render(<Donut data={data} />)

        const label = screen.getByRole('img').getAttribute('aria-label') ?? ''
        expect(label.startsWith('6 — ')).toBe(true)
        expect(label).not.toContain('Total')
        expect(label).toContain('TypeScript: 3 (50%)')
        expect(label).toContain('Go: 2 (33%)')
        expect(label).toContain('Rust: 1 (17%)')
    })

    it('图例与空态行为不倒退', () => {
        const { rerender } = render(<Donut data={data} />)
        expect(screen.getByText('50%')).toBeTruthy()
        expect(screen.getAllByText('TypeScript').length).toBeGreaterThan(0)

        rerender(<Donut data={[{ label: 'X', value: 0, color: '#000000' }]} />)
        expect(screen.queryByRole('img')).toBeNull()
        expect(screen.getByText('—')).toBeTruthy()
    })
})
