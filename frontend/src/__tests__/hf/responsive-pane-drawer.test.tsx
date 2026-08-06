import * as React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ResponsivePaneDrawer } from '@/components/hf/ResponsivePaneDrawer'

function ControlledDrawer({
    side,
    onOpenChange,
    withDescription = true,
}: {
    side?: 'left' | 'right' | 'bottom'
    onOpenChange?: (open: boolean) => void
    withDescription?: boolean
}) {
    const [open, setOpen] = React.useState(true)
    return (
        <ResponsivePaneDrawer
            open={open}
            onOpenChange={(next) => {
                setOpen(next)
                onOpenChange?.(next)
            }}
            title="Pane details"
            description={withDescription ? 'Inspect the pane' : undefined}
            side={side}
        >
            <p>Drawer body</p>
        </ResponsivePaneDrawer>
    )
}

describe('ResponsivePaneDrawer', () => {
    it('受控关闭时不渲染任何内容', () => {
        render(
            <ResponsivePaneDrawer open={false} onOpenChange={() => {}} title="Pane details" description="desc">
                <p>Drawer body</p>
            </ResponsivePaneDrawer>
        )
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(screen.queryByText('Drawer body')).toBeNull()
    })

    it('打开时渲染标题、描述与内容，语义为 dialog', () => {
        render(<ControlledDrawer />)
        expect(screen.getByRole('dialog')).toBeTruthy()
        expect(screen.getByText('Pane details')).toBeTruthy()
        expect(screen.getByText('Inspect the pane')).toBeTruthy()
        expect(screen.getByText('Drawer body')).toBeTruthy()
    })

    it('点击关闭按钮只回调 onOpenChange(false)，由消费者控制关闭', () => {
        const onOpenChange = vi.fn()
        render(<ControlledDrawer onOpenChange={onOpenChange} />)

        fireEvent.click(screen.getByRole('button', { name: 'Close' }))

        expect(onOpenChange).toHaveBeenCalledWith(false)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('ESC 触发取消契约：回调 false 且不自行改变受控状态', () => {
        const onOpenChange = vi.fn()
        render(<ControlledDrawer onOpenChange={onOpenChange} />)

        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

        expect(onOpenChange).toHaveBeenCalledWith(false)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('缺省 side 为 right 抽屉（定宽全高），动画变量右进右出', () => {
        render(<ControlledDrawer />)
        const dialog = screen.getByRole('dialog')
        expect(dialog.className).toContain('right-0')
        expect(dialog.className).toContain('h-full')
        expect(dialog.style.getPropertyValue('--tw-enter-translate-x')).toBe('100%')
        expect(dialog.style.getPropertyValue('--tw-enter-translate-y')).toBe('0')
        expect(dialog.style.getPropertyValue('--tw-exit-translate-x')).toBe('100%')
        expect(dialog.style.getPropertyValue('--tw-exit-translate-y')).toBe('0')
        expect(dialog.style.getPropertyValue('--tw-enter-scale')).toBe('1')
        expect(dialog.style.getPropertyValue('--tw-exit-scale')).toBe('1')
    })

    it('side=left 时锚定左边缘，动画变量左进左出', () => {
        render(<ControlledDrawer side="left" />)
        const dialog = screen.getByRole('dialog')
        expect(dialog.className).toContain('left-0')
        expect(dialog.className).toContain('h-full')
        expect(dialog.style.getPropertyValue('--tw-enter-translate-x')).toBe('-100%')
        expect(dialog.style.getPropertyValue('--tw-enter-translate-y')).toBe('0')
        expect(dialog.style.getPropertyValue('--tw-exit-translate-x')).toBe('-100%')
        expect(dialog.style.getPropertyValue('--tw-exit-translate-y')).toBe('0')
        expect(dialog.style.getPropertyValue('--tw-enter-scale')).toBe('1')
        expect(dialog.style.getPropertyValue('--tw-exit-scale')).toBe('1')
    })

    it('side=bottom 时为底抽且限制最大高度，动画变量下进下出', () => {
        render(<ControlledDrawer side="bottom" />)
        const dialog = screen.getByRole('dialog')
        expect(dialog.className).toContain('bottom-0')
        expect(dialog.className).toContain('max-h-[85vh]')
        expect(dialog.style.getPropertyValue('--tw-enter-translate-x')).toBe('0')
        expect(dialog.style.getPropertyValue('--tw-enter-translate-y')).toBe('100%')
        expect(dialog.style.getPropertyValue('--tw-exit-translate-x')).toBe('0')
        expect(dialog.style.getPropertyValue('--tw-exit-translate-y')).toBe('100%')
        expect(dialog.style.getPropertyValue('--tw-enter-scale')).toBe('1')
        expect(dialog.style.getPropertyValue('--tw-exit-scale')).toBe('1')
    })

    it('reduced-motion 时关闭进出动画与过渡时长', () => {
        render(<ControlledDrawer />)
        const dialog = screen.getByRole('dialog')
        expect(dialog.className).toContain('motion-reduce:data-[state=open]:animate-none')
        expect(dialog.className).toContain('motion-reduce:data-[state=closed]:animate-none')
        expect(dialog.className).toContain('motion-reduce:duration-0')
    })

    it('有 description 时 aria-describedby 指向真实描述元素', () => {
        render(<ControlledDrawer />)
        const dialog = screen.getByRole('dialog')
        const describedBy = dialog.getAttribute('aria-describedby')
        expect(describedBy).toBeTruthy()
        const description = document.getElementById(describedBy!)
        expect(description).not.toBeNull()
        expect(description!.textContent).toBe('Inspect the pane')
    })

    it('无 description 时不渲染 aria-describedby 属性', () => {
        render(<ControlledDrawer withDescription={false} />)
        const dialog = screen.getByRole('dialog')
        expect(dialog.hasAttribute('aria-describedby')).toBe(false)
        expect(screen.queryByText('Inspect the pane')).toBeNull()
    })
})
