import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '@/components/ui/button'
import { SelectionActionBar } from '@/components/hf/SelectionActionBar'

const formatSelected = (count: number) => `${count} selected`

describe('SelectionActionBar', () => {
    it('渲染带可访问名的 region、可见选中数与清除按钮', () => {
        const onClear = vi.fn()
        const formatCount = vi.fn(formatSelected)
        render(
            <SelectionActionBar
                count={3}
                primaryAction={<button type="button">Export</button>}
                onClear={onClear}
                label="Selection actions"
                clearLabel="Clear selection"
                formatCount={formatCount}
            />
        )

        expect(screen.getByRole('region', { name: 'Selection actions' })).toBeTruthy()
        // live 文案只渲染 formatCount 的返回值，且 formatter 收到真实 count
        expect(formatCount).toHaveBeenCalledWith(3)
        expect(screen.getByText('3 selected')).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
        expect(onClear).toHaveBeenCalledTimes(1)
    })

    it('label / clearLabel / formatCount 均必填：文案完全由消费者 locale 决定', () => {
        const formatCount = vi.fn((count: number) => `已选 ${count} 项`)
        render(
            <SelectionActionBar
                count={1}
                primaryAction={<button type="button">Export</button>}
                onClear={() => {}}
                label="批量操作"
                clearLabel="清空选择"
                formatCount={formatCount}
            />
        )
        expect(screen.getByRole('region', { name: '批量操作' })).toBeTruthy()
        expect(screen.getByRole('button', { name: '清空选择' })).toBeTruthy()
        expect(formatCount).toHaveBeenCalledWith(1)
        expect(screen.getByText('已选 1 项')).toBeTruthy()
    })

    it('primaryAction 槽位可容纳消费者的 Button 与 Link', () => {
        render(
            <SelectionActionBar
                count={2}
                primaryAction={
                    <>
                        <Button variant="primary">Apply</Button>
                        <a href="/bulk">Bulk page</a>
                    </>
                }
                onClear={() => {}}
                label="Selection actions"
                clearLabel="Clear selection"
                formatCount={formatSelected}
            />
        )
        expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy()
        expect(screen.getByRole('link', { name: 'Bulk page' })).toBeTruthy()
    })

    it('清除操作可键盘达（原生 button、未禁用、tabIndex=0）', () => {
        render(
            <SelectionActionBar
                count={1}
                primaryAction={null}
                onClear={() => {}}
                label="Selection actions"
                clearLabel="Clear selection"
                formatCount={formatSelected}
            />
        )

        const clear = screen.getByRole('button', { name: 'Clear selection' })
        expect(clear.tagName).toBe('BUTTON')
        expect(clear.hasAttribute('disabled')).toBe(false)
        expect((clear as HTMLButtonElement).tabIndex).toBe(0)
    })

    it('容器带 flex-wrap 与 min-w-0（375px 不溢出的布局契约）', () => {
        render(
            <SelectionActionBar
                count={1}
                primaryAction={null}
                onClear={() => {}}
                label="Selection actions"
                clearLabel="Clear selection"
                formatCount={formatSelected}
            />
        )

        const region = screen.getByRole('region', { name: 'Selection actions' })
        expect(region.className).toContain('flex-wrap')
        expect(region.className).toContain('min-w-0')
    })
})
