import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CodeBlock } from '@/components/hf/CodeBlock'

describe('CodeBlock', () => {
    it('语义为 <pre><code> 并渲染内容', () => {
        render(<CodeBlock content={'const a = 1'} ariaLabel="Example code" />)

        const pre = screen.getByRole('region', { name: 'Example code' })
        expect(pre.tagName).toBe('PRE')
        const code = pre.querySelector('code')
        expect(code).not.toBeNull()
        expect(code!.textContent).toBe('const a = 1')
    })

    it('pre 是命名 region 地标且 tabIndex=0（键盘可滚动）', () => {
        render(<CodeBlock content="x" ariaLabel="Build log" />)

        const pre = screen.getByRole('region', { name: 'Build log' })
        expect(pre.tabIndex).toBe(0)
    })

    it('使用 --code-bg / --code-fg token 且 overflow-auto（长行不撑破容器）', () => {
        render(<CodeBlock content="x" ariaLabel="c" />)

        const pre = screen.getByRole('region', { name: 'c' })
        expect(pre.className).toContain('bg-[var(--code-bg)]')
        expect(pre.className).toContain('text-[var(--code-fg)]')
        expect(pre.className).toContain('overflow-auto')
        expect(pre.className).toContain('max-w-full')
    })

    it('maxHeight 数字按 px、字符串原样应用', () => {
        const { rerender } = render(<CodeBlock content="x" ariaLabel="c" maxHeight={240} />)
        expect(screen.getByRole('region', { name: 'c' }).style.maxHeight).toBe('240px')

        rerender(<CodeBlock content="x" ariaLabel="c" maxHeight="12rem" />)
        expect(screen.getByRole('region', { name: 'c' }).style.maxHeight).toBe('12rem')
    })

    it('缺省不设置 maxHeight 内联样式', () => {
        render(<CodeBlock content="x" ariaLabel="c" />)
        expect(screen.getByRole('region', { name: 'c' }).style.maxHeight).toBe('')
    })

    it('language 渲染辅助标签（aria-hidden）与 language-* 类，pre 加 pt-8 防角标覆盖首行', () => {
        const { container } = render(<CodeBlock content="x" ariaLabel="c" language="typescript" />)

        const chip = container.querySelector('[aria-hidden="true"]')
        expect(chip).not.toBeNull()
        expect(chip!.textContent).toBe('typescript')
        expect(container.querySelector('pre code')!.className).toContain('language-typescript')
        expect(screen.getByRole('region', { name: 'c' }).className).toContain('pt-8')
    })

    it('无 language 时不渲染辅助标签，pre 不加 pt-8', () => {
        const { container } = render(<CodeBlock content="x" ariaLabel="c" />)
        expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
        expect(screen.getByRole('region', { name: 'c' }).className).not.toContain('pt-8')
    })

    it('className 合并到外层容器', () => {
        const { container } = render(<CodeBlock content="x" ariaLabel="c" className="mt-4" />)
        expect(container.firstElementChild!.className).toContain('mt-4')
    })

    it('renderContent 渲染槽替换 code 内纯文本，region/tabIndex 契约不变', () => {
        render(
            <CodeBlock
                content='{"a":1}'
                ariaLabel="JSON payload"
                language="json"
                renderContent={(source) => <span data-testid="highlighted">{source.toUpperCase()}</span>}
            />
        )

        const pre = screen.getByRole('region', { name: 'JSON payload' })
        expect(pre.tabIndex).toBe(0)
        const highlighted = pre.querySelector('[data-testid="highlighted"]')
        expect(highlighted).not.toBeNull()
        expect(highlighted!.textContent).toBe('{"A":1}')
        // language 角标与 language-* 类在高亮模式下仍保留
        expect(pre.querySelector('code')!.className).toContain('language-json')
    })

    it('不传 renderContent 时 code 内仍是原样纯文本', () => {
        render(<CodeBlock content="plain text" ariaLabel="c" />)
        const code = screen.getByRole('region', { name: 'c' }).querySelector('code')
        expect(code!.textContent).toBe('plain text')
        expect(code!.children.length).toBe(0)
    })
})
