import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ErrorState } from '@/components/hf/ErrorState'

describe('ErrorState', () => {
    it('page 变体：role="alert"，展示标题/描述，onRetry 存在时渲染可键盘聚焦的重试按钮', () => {
        const onRetry = vi.fn()
        render(<ErrorState variant="page" title="加载失败" description="请稍后重试" onRetry={onRetry} />)

        expect(screen.getByRole('alert').className).toContain('text-center')
        expect(screen.getByText('加载失败')).toBeTruthy()
        expect(screen.getByText('请稍后重试')).toBeTruthy()

        const retryButton = screen.getByRole('button', { name: 'Retry' }) as HTMLButtonElement
        retryButton.focus()
        expect(document.activeElement).toBe(retryButton)
        fireEvent.click(retryButton)
        expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('inline 变体：紧凑布局，支持自定义重试文案', () => {
        const onRetry = vi.fn()
        render(<ErrorState variant="inline" title="同步失败" onRetry={onRetry} retryLabel="重试" />)

        expect(screen.getByRole('alert').className).toContain('text-sm')
        fireEvent.click(screen.getByRole('button', { name: '重试' }))
        expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('没有 onRetry 时不渲染任何按钮', () => {
        render(<ErrorState title="出错了" />)
        expect(screen.getByRole('alert')).toBeTruthy()
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('error 归一化：Error 取 message、string 原样、对象忽略，绝不渲染 stack', () => {
        const err = new Error('boom')
        err.stack = 'STACKTRACE_SHOULD_NOT_RENDER'
        const { container, rerender } = render(<ErrorState title="失败" error={err} />)
        expect(screen.getByText('boom')).toBeTruthy()
        expect(container.textContent).not.toContain('STACKTRACE_SHOULD_NOT_RENDER')

        rerender(<ErrorState title="失败" error="plain failure" />)
        expect(screen.getByText('plain failure')).toBeTruthy()

        rerender(<ErrorState title="失败" error={{ code: 500 }} />)
        expect(container.textContent).not.toContain('[object Object]')
        expect(container.textContent).not.toContain('500')
    })
})
