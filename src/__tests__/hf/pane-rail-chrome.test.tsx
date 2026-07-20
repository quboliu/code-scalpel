import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PaneRailChrome } from '@/components/hf/PaneRailChrome'

function renderRail(overrides: Partial<Parameters<typeof PaneRailChrome>[0]> = {}) {
    const onToggle = vi.fn()
    const utils = render(
        <PaneRailChrome
            side="left"
            title="Filters"
            expanded={false}
            onToggle={onToggle}
            aria-controls="filters-panel"
            toggleLabel="Toggle filters"
            {...overrides}
        >
            <p>Facet groups</p>
        </PaneRailChrome>
    )
    return { onToggle, ...utils }
}

describe('PaneRailChrome', () => {
    it('折叠态：toggle 带 aria-expanded=false 与 aria-controls，面板 hidden，轨道显示标题', () => {
        const { container } = renderRail()

        const toggle = screen.getByRole('button', { name: 'Toggle filters' })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(toggle.getAttribute('aria-controls')).toBe('filters-panel')

        const panel = container.querySelector('#filters-panel')
        expect(panel).not.toBeNull()
        expect(panel!.hasAttribute('hidden')).toBe(true)

        // 折叠态旋转标题（装饰性，aria-hidden）存在且唯一
        expect(screen.getByText('Filters')).toBeTruthy()
    })

    it('点击 toggle 以目标状态回调 onToggle', () => {
        const { onToggle } = renderRail()
        fireEvent.click(screen.getByRole('button', { name: 'Toggle filters' }))
        expect(onToggle).toHaveBeenCalledWith(true)
    })

    it('展开态：aria-expanded=true，面板可见并渲染头部标题与 children', () => {
        const { container } = renderRail({ expanded: true })

        const toggle = screen.getByRole('button', { name: 'Toggle filters' })
        expect(toggle.getAttribute('aria-expanded')).toBe('true')

        const panel = container.querySelector('#filters-panel')
        expect(panel!.hasAttribute('hidden')).toBe(false)
        expect(screen.getByText('Filters')).toBeTruthy()
        expect(screen.getByText('Facet groups')).toBeTruthy()
    })

    it('toggleLabel 必填：可访问名完全由消费者提供（组件不拼接英文默认）', () => {
        renderRail({ toggleLabel: '筛选面板开关' })
        expect(screen.getByRole('button', { name: '筛选面板开关' })).toBeTruthy()
        expect(screen.queryByRole('button', { name: /Expand|Collapse/ })).toBeNull()
    })

    it('side=right 时轨道镜像到右侧（data-side 契约）', () => {
        const { container } = renderRail({ side: 'right' })
        expect(container.firstElementChild!.getAttribute('data-side')).toBe('right')
        expect(screen.getByRole('button', { name: 'Toggle filters' })).toBeTruthy()
    })
})
