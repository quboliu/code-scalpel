import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ParadigmShelfCard } from '@/components/paradigms/ParadigmShelfCard'
import type { Paradigm } from '@/lib/api'

const openParadigm = vi.hoisted(() => vi.fn())

vi.mock('@/components/paradigms/ParadigmPeekDrawer', () => ({
    useParadigmPeek: () => ({ openParadigm }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'zh',
        t: (key: string) => key,
    }),
}))

const paradigm: Paradigm = {
    id: '11111111-1111-4111-8111-111111111111',
    owner_id: '22222222-2222-4222-8222-222222222222',
    visibility: 'private',
    target_kind: 'document',
    origin: 'system',
    title: '分层架构范式',
    summary: '按层收敛依赖方向。',
    body_markdown: '## 定位与理念\n\n分层。',
    engine: null,
    applicability: '',
    user_edited: false,
    forked_from: null,
    published_version_id: null,
    source_meta: {},
    created_at: '2026-07-15T00:00:00Z',
    updated_at: '2026-07-15T00:00:00Z',
}

const LONG_SUMMARY = '这是一段足够长的范式摘要，用来验证卡面截断与展开交互的行为。'.repeat(5)

const t = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}:${JSON.stringify(vars)}` : key

function renderShelf(options?: { summary?: string; onSelect?: () => void }) {
    return render(
        <ParadigmShelfCard
            item={{
                paradigm: options?.summary != null ? { ...paradigm, summary: options.summary } : paradigm,
                linkCount: 1,
                currentVersionNo: 3,
            }}
            locale="zh"
            t={t}
            onSelect={options?.onSelect}
        />,
    )
}

afterEach(() => {
    vi.clearAllMocks()
})

describe('ParadigmShelfCard（共享卡面 UIUX）', () => {
    it('默认模式整卡打开全局速览（既有行为保持）', () => {
        renderShelf()

        fireEvent.click(screen.getByRole('button', { name: /分层架构范式/ }))

        expect(openParadigm).toHaveBeenCalledWith(paradigm.id)
    })

    it('Picker 模式整卡回填 onSelect（既有行为保持）', () => {
        const onSelect = vi.fn()
        renderShelf({ onSelect })

        fireEvent.click(screen.getByRole('button', { name: /分层架构范式/ }))

        expect(onSelect).toHaveBeenCalledTimes(1)
        expect(openParadigm).not.toHaveBeenCalled()
    })

    it('提供 selectAriaLabel 但无 onSelect 时，可访问名称仍是 open label 且点击打开速览', () => {
        render(
            <ParadigmShelfCard
                item={{ paradigm, linkCount: 1, currentVersionNo: 3 }}
                locale="zh"
                t={t}
                selectAriaLabel="选择以融合"
            />,
        )

        expect(screen.queryByRole('button', { name: '选择以融合' })).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: /paradigms\.shelf\.open/ }))

        expect(openParadigm).toHaveBeenCalledWith(paradigm.id)
    })

    it('Picker 模式使用 selectAriaLabel 作为可访问名称', () => {
        const onSelect = vi.fn()
        render(
            <ParadigmShelfCard
                item={{ paradigm }}
                locale="zh"
                t={t}
                onSelect={onSelect}
                selectAriaLabel="选择以融合"
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: '选择以融合' }))

        expect(onSelect).toHaveBeenCalledTimes(1)
        expect(openParadigm).not.toHaveBeenCalled()
    })

    it('与空间卡同享摘要净化语义：markdown 装饰被剥离', () => {
        renderShelf({
            summary: '## 核心理念\n\n- **分层** 与 ~~过时~~ `依赖` [文档](https://example.com)',
        })

        expect(screen.getByText('核心理念 分层 与 过时 依赖 文档')).toBeTruthy()
        expect(screen.queryByText(/## 核心理念/)).toBeNull()
        expect(screen.queryByText(/\*\*分层\*\*/)).toBeNull()
    })

    it('长摘要 disclosure：原生 button、与 action 同级、aria 关系正确，展开不触发速览', () => {
        renderShelf({ summary: LONG_SUMMARY })

        const disclosure = screen.getByRole('button', { name: 'paradigms.shelf.summaryShowMore' })
        // 结构性结果：原生 <button type="button">，父链上不存在任何 button——
        // 整卡 action（覆盖层）是它的同级元素，不是祖先。
        expect(disclosure.tagName).toBe('BUTTON')
        expect(disclosure.getAttribute('type')).toBe('button')
        expect(disclosure.parentElement?.closest('button')).toBeNull()
        expect(disclosure.getAttribute('aria-expanded')).toBe('false')
        const regionId = disclosure.getAttribute('aria-controls')
        expect(regionId).toBeTruthy()
        const region = document.getElementById(regionId as string)
        expect(region?.textContent).toBe(LONG_SUMMARY)
        expect(region?.className).toContain('line-clamp-2')

        // 键盘事件不会泄漏触发整卡速览（原生 button 的 Enter/Space 只激活自身 click）。
        fireEvent.keyDown(disclosure, { key: 'Enter' })
        fireEvent.keyDown(disclosure, { key: ' ' })
        fireEvent.keyUp(disclosure, { key: ' ' })
        expect(openParadigm).not.toHaveBeenCalled()

        fireEvent.click(disclosure)

        expect(openParadigm).not.toHaveBeenCalled()
        expect(
            screen.getByRole('button', { name: 'paradigms.shelf.summaryShowLess' }).getAttribute('aria-expanded'),
        ).toBe('true')
        expect(region?.className).not.toContain('line-clamp-2')
        expect(region?.textContent).toBe(LONG_SUMMARY)
    })

    it('Picker 模式下 disclosure 不触发圈选回填，action 覆盖层仍回填', () => {
        const onSelect = vi.fn()
        renderShelf({ summary: LONG_SUMMARY, onSelect })

        const disclosure = screen.getByRole('button', { name: 'paradigms.shelf.summaryShowMore' })
        expect(disclosure.tagName).toBe('BUTTON')
        expect(disclosure.parentElement?.closest('button')).toBeNull()

        fireEvent.click(disclosure)
        fireEvent.keyDown(disclosure, { key: 'Enter' })
        fireEvent.keyDown(disclosure, { key: ' ' })
        expect(onSelect).not.toHaveBeenCalled()
        expect(
            screen.getByRole('button', { name: 'paradigms.shelf.summaryShowLess' }).getAttribute('aria-expanded'),
        ).toBe('true')

        // 原先可点击区域（整卡 action 覆盖层）仍调用同一 onSelect。
        fireEvent.click(screen.getByRole('button', { name: /分层架构范式/ }))
        expect(onSelect).toHaveBeenCalledTimes(1)
        expect(openParadigm).not.toHaveBeenCalled()
    })

    it('短摘要无 disclosure；空摘要不渲染摘要段落', () => {
        const { container, unmount } = renderShelf()
        expect(screen.getByText('按层收敛依赖方向。')).toBeTruthy()
        expect(screen.queryByRole('button', { name: /summaryShow/ })).toBeNull()
        unmount()

        const empty = renderShelf({ summary: '** **' })
        expect(screen.queryByRole('button', { name: /summaryShow/ })).toBeNull()
        expect(empty.container.querySelector('p')).toBeNull()
    })
})
