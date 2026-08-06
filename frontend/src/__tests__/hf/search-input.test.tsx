import * as React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SearchInput } from '@/components/hf/SearchInput'

describe('SearchInput', () => {
    it('以 aria-label 命名 searchbox，渲染占位与装饰性搜索图标', () => {
        const { container } = render(
            <SearchInput
                value=""
                onChange={() => {}}
                aria-label="Search repositories"
                clearLabel="Clear search"
                placeholder="Filter repos"
            />
        )
        expect(screen.getByRole('searchbox', { name: 'Search repositories' })).toBeTruthy()
        expect(screen.getByPlaceholderText('Filter repos')).toBeTruthy()
        expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    })

    it('change 以字符串值回调 onChange', () => {
        const onChange = vi.fn()
        render(<SearchInput value="" onChange={onChange} aria-label="Search repositories" clearLabel="Clear search" />)

        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'scalpel' } })

        expect(onChange).toHaveBeenCalledWith('scalpel')
    })

    it('空值时不显示清除按钮', () => {
        render(<SearchInput value="" onChange={() => {}} aria-label="Search repositories" clearLabel="Clear search" />)
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull()
    })

    it('非空时显示带独立可访问名的清除按钮，缺省清除回退 onChange("")', () => {
        const onChange = vi.fn()
        render(<SearchInput value="abc" onChange={onChange} aria-label="Search repositories" clearLabel="Clear search" />)

        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))

        expect(onChange).toHaveBeenCalledWith('')
    })

    it('onClear 提供时接管清除，不再回调 onChange', () => {
        const onChange = vi.fn()
        const onClear = vi.fn()
        render(
            <SearchInput
                value="abc"
                onChange={onChange}
                onClear={onClear}
                aria-label="Search repositories"
                clearLabel="Clear search"
            />
        )

        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))

        expect(onClear).toHaveBeenCalledTimes(1)
        expect(onChange).not.toHaveBeenCalled()
    })

    it('clearLabel 必填：清除按钮可访问名完全由消费者提供（组件无英文默认）', () => {
        render(<SearchInput value="abc" onChange={() => {}} aria-label="Search repositories" clearLabel="清除搜索" />)
        expect(screen.getByRole('button', { name: '清除搜索' })).toBeTruthy()
    })

    it('支持 ref 直达底层 input 元素', () => {
        const ref = React.createRef<HTMLInputElement>()
        render(
            <SearchInput ref={ref} value="" onChange={() => {}} aria-label="Search repositories" clearLabel="Clear search" />
        )

        expect(ref.current).not.toBeNull()
        expect(ref.current!.tagName).toBe('INPUT')
        expect(ref.current).toBe(screen.getByRole('searchbox'))
    })

    it('disabled 时输入框禁用且不显示清除按钮', () => {
        render(
            <SearchInput value="abc" onChange={() => {}} aria-label="Search repositories" clearLabel="Clear search" disabled />
        )

        const input = screen.getByRole('searchbox') as HTMLInputElement
        expect(input.disabled).toBe(true)
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull()
    })

    it('className 合并到底层 input（保留图标内边距契约）', () => {
        render(
            <SearchInput
                value=""
                onChange={() => {}}
                aria-label="Search repositories"
                clearLabel="Clear search"
                className="max-w-xs"
            />
        )

        const input = screen.getByRole('searchbox')
        expect(input.className).toContain('max-w-xs')
        expect(input.className).toContain('pl-9')
    })
})
