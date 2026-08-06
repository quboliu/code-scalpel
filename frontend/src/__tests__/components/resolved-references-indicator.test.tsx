import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ResolvedReferencesIndicator } from '@/components/paradigms/ResolvedReferencesIndicator'
import type { ResolvedParadigmReference } from '@/lib/api'

const openParadigm = vi.hoisted(() => vi.fn())

vi.mock('@/components/paradigms/ParadigmPeekDrawer', () => ({
    useParadigmPeek: () => ({ openParadigm }),
}))

const translations = vi.hoisted<Record<string, string>>(() => ({
    'paradigms.origin.system': '系统',
    'paradigms.origin.user': '手创',
    'paradigms.origin.fusion': '融合',
    'paradigms.assetKind.codeset': '代码集',
    'paradigms.assetKind.document': '文档',
    'paradigms.assetKind.diagram': '图集',
    'paradigms.references.active': '✦ 参照中：{name}（{count} 范式合参）',
    'paradigms.references.activeFallback': '已选参照',
    'paradigms.references.details': '本次实际合入的范式',
    'paradigms.references.draftVersion': '当前草稿 · 无冻结版',
    'paradigms.references.resolving': '正在解析参照范式…',
    'paradigms.references.version': '冻结版 v{version}',
    'paradigms.references.viaAsset': '经由 {kind} · {id}',
    'paradigms.references.truncated': '已截断',
    'paradigms.references.open': '打开范式 {title}',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'zh',
        t: (key: string, vars?: Record<string, string | number>) => {
            const template = translations[key] ?? key
            return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? `{${name}}`))
        },
    }),
}))

const resolvedReferences: ResolvedParadigmReference[] = [
    {
        paradigm_id: '11111111-1111-4111-8111-111111111111',
        title: '证据先行的工程叙事',
        origin: 'user',
        latest_version_no: 0,
        via_asset: {
            asset_kind: 'document',
            id: '22222222-2222-4222-8222-222222222222',
        },
        truncated: true,
    },
    {
        paradigm_id: '33333333-3333-4333-8333-333333333333',
        title: '分层单体架构章法',
        origin: 'system',
        latest_version_no: 7,
    },
]

describe('ResolvedReferencesIndicator', () => {
    it('点开后展示 resolved references 的出身、冻结版号、资产溯源与截断标记', async () => {
        render(
            <ResolvedReferencesIndicator
                resolvedReferences={resolvedReferences}
                selectedReferences={[{ kind: 'asset', id: 'ignored-after-completion', label: '选中时标签' }]}
            />,
        )

        expect(screen.getByTestId('resolved-references-trigger').textContent).toContain('选中时标签')
        expect(screen.getByTestId('resolved-references-trigger').textContent).toContain('2 范式合参')

        fireEvent.pointerDown(screen.getByTestId('resolved-references-trigger'), {
            button: 0,
            ctrlKey: false,
        })

        const firstItem = await screen.findByRole('menuitem', { name: '打开范式 证据先行的工程叙事' })
        expect(screen.getByText('手创')).toBeTruthy()
        expect(screen.getByText('当前草稿 · 无冻结版')).toBeTruthy()
        expect(screen.getByText('经由 文档 · 22222222-2222-4222-8222-222222222222')).toBeTruthy()
        expect(screen.getByText('已截断')).toBeTruthy()

        screen.getByRole('menuitem', { name: '打开范式 分层单体架构章法' })
        expect(screen.getByText('系统')).toBeTruthy()
        expect(screen.getByText('冻结版 v7')).toBeTruthy()

        fireEvent.click(firstItem)
        expect(openParadigm).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111')
    })

    it('只有 active selected references 时显示 chip label 与解析中占位', async () => {
        render(
            <ResolvedReferencesIndicator
                active
                selectedReferences={[
                    {
                        kind: 'asset',
                        id: '44444444-4444-4444-8444-444444444444',
                        label: 'code-scalpel',
                        paradigmCount: 3,
                    },
                ]}
            />,
        )

        expect(screen.getByTestId('resolved-references-trigger').textContent).toContain('code-scalpel')
        expect(screen.getByTestId('resolved-references-trigger').textContent).toContain('3 范式合参')

        fireEvent.pointerDown(screen.getByTestId('resolved-references-trigger'), {
            button: 0,
            ctrlKey: false,
        })

        expect((await screen.findByTestId('resolved-references-resolving')).textContent).toContain('正在解析参照范式…')
    })

    it('没有 resolved 且没有 active selected references 时不渲染', () => {
        const { container, rerender } = render(<ResolvedReferencesIndicator />)
        expect(container.firstChild).toBeNull()

        rerender(
            <ResolvedReferencesIndicator
                selectedReferences={[{ kind: 'paradigm', id: 'not-active', label: '未发送范式' }]}
            />,
        )
        expect(container.firstChild).toBeNull()
    })
})
