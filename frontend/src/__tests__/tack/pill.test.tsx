import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Pill } from '@/components/tack/Pill'

describe('Pill', () => {
    it('选中态暴露 aria-pressed=true', () => {
        render(
            <Pill active onClick={() => {}}>
                全部
            </Pill>
        )
        expect(screen.getByRole('button', { name: '全部' }).getAttribute('aria-pressed')).toBe('true')
    })

    it('未选中态暴露 aria-pressed=false，计数与点击行为不变', () => {
        const onClick = vi.fn()
        render(
            <Pill active={false} count={12} onClick={onClick}>
                待处理
            </Pill>
        )
        const button = screen.getByRole('button')
        expect(button.textContent).toBe('待处理12')
        expect(button.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(button)
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    it('装饰点对读屏隐藏，不作为唯一语义', () => {
        const { container } = render(
            <Pill active dot="#2a78d6" onClick={() => {}}>
                运行中
            </Pill>
        )
        expect(container.querySelector('span[aria-hidden="true"]')).not.toBeNull()
        expect(screen.getByRole('button', { name: '运行中' }).getAttribute('aria-pressed')).toBe('true')
    })
})
