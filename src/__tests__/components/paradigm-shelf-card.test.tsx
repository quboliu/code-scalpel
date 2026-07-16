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
    target_kind: 'codeset',
    origin: 'user',
    title: '分层架构范式',
    summary: '按层收敛依赖方向。',
    body_markdown: '## 原则\n\n依赖向内。',
    engine: null,
    applicability: '',
    user_edited: true,
    forked_from: null,
    published_version_id: null,
    source_meta: {},
    created_at: '2026-07-15T00:00:00Z',
    updated_at: '2026-07-16T00:00:00Z',
}

const t = (key: string, vars?: Record<string, string | number>) =>
    key === 'paradigms.shelf.open'
        ? `打开范式 ${vars?.title}`
        : key

describe('ParadigmShelfCard', () => {
    afterEach(() => {
        vi.clearAllMocks()
    })

    it('普通模式点击整卡打开全局范式速览', () => {
        render(
            <ParadigmShelfCard
                item={{ paradigm, linkCount: 2, currentVersionNo: 3 }}
                locale="zh"
                t={t}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: `打开范式 ${paradigm.title}` }))

        expect(openParadigm).toHaveBeenCalledWith(paradigm.id)
        expect(screen.queryByRole('link', { name: `打开范式 ${paradigm.title}` })).toBeNull()
    })

    it('圈选模式继续执行 onSelect，不打开速览', () => {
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
})
