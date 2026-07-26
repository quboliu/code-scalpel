import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog, type ConfirmDialogProps } from '@/components/hf/ConfirmDialog'

function renderDialog(props: Partial<ConfirmDialogProps> = {}) {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog open title="删除该项目？" confirmLabel="删除" onConfirm={onConfirm} onCancel={onCancel} {...props} />)
    return { onConfirm, onCancel }
}

describe('ConfirmDialog', () => {
    it('渲染标题/描述，确认键每次点击只调一次 onConfirm 且不触发 onCancel', () => {
        const { onConfirm, onCancel } = renderDialog({ description: '删除后不可恢复' })

        expect(screen.getByRole('dialog', { name: '删除该项目？' })).toBeTruthy()
        expect(screen.getByText('删除后不可恢复')).toBeTruthy()

        const confirmButton = screen.getByRole('button', { name: '删除' })
        expect(confirmButton.className).not.toContain('bg-destructive')
        fireEvent.click(confirmButton)
        expect(onConfirm).toHaveBeenCalledTimes(1)
        expect(onCancel).not.toHaveBeenCalled()
    })

    it('open=false 时不渲染对话框', () => {
        render(<ConfirmDialog open={false} title="t" confirmLabel="c" onConfirm={vi.fn()} onCancel={vi.fn()} />)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('danger 使用 destructive 确认键', () => {
        renderDialog({ danger: true })
        expect(screen.getByRole('button', { name: '删除' }).className).toContain('bg-destructive')
    })

    it('取消键收敛到 onCancel，支持自定义取消文案', () => {
        const { onConfirm, onCancel } = renderDialog({ cancelLabel: '再想想' })

        fireEvent.click(screen.getByRole('button', { name: '再想想' }))
        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(onConfirm).not.toHaveBeenCalled()
    })

    it('ESC 与右上角关闭按钮都收敛到 onCancel', () => {
        const { onCancel } = renderDialog()

        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
        expect(onCancel).toHaveBeenCalledTimes(1)

        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
        expect(onCancel).toHaveBeenCalledTimes(2)
    })

    it('overlay 外部点击收敛到 onCancel', async () => {
        const { onCancel } = renderDialog()

        // Radix 的 document pointerdown listener 在 setTimeout(0) 后才注册，先等待其就绪。
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0))
        })
        fireEvent.pointerDown(document.body)
        expect(onCancel).toHaveBeenCalledTimes(1)
    })

    it('pending：确认键 loading 禁用、隐藏关闭按钮，ESC/overlay 不会取消在途操作', async () => {
        const { onConfirm, onCancel } = renderDialog({ pending: true, danger: true })

        const confirmButton = screen.getByRole('button', { name: '删除' }) as HTMLButtonElement
        expect(confirmButton.disabled).toBe(true)
        expect(confirmButton.className).toContain('bg-destructive')
        expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()

        // Radix 的 document pointerdown listener 在 setTimeout(0) 后才注册，先等待其就绪。
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0))
        })
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
        fireEvent.pointerDown(document.body)
        expect(onCancel).toHaveBeenCalledTimes(0)
        expect(onConfirm).not.toHaveBeenCalled()
        expect(screen.getByRole('dialog')).toBeTruthy()
    })

    it('无 description 时 dialog 不带 aria-describedby', () => {
        renderDialog()
        expect(screen.getByRole('dialog').hasAttribute('aria-describedby')).toBe(false)
    })

    it('有 description 时 aria-describedby 指向真实 DOM 元素', () => {
        renderDialog({ description: '删除后不可恢复' })

        const describedBy = screen.getByRole('dialog').getAttribute('aria-describedby')
        expect(describedBy).toBeTruthy()
        const target = document.getElementById(describedBy as string)
        expect(target).not.toBeNull()
        expect((target as HTMLElement).textContent).toBe('删除后不可恢复')
    })
})
