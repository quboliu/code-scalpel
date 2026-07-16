import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'
import { api, type Paradigm, type ParadigmFrozenVersion } from '@/lib/api'

const openParadigm = vi.hoisted(() => vi.fn())

vi.mock('@/components/paradigms/ParadigmPeekDrawer', () => ({
    useParadigmPeek: () => ({ openParadigm }),
}))

const translations = vi.hoisted<Record<string, string>>(() => ({
    'paradigms.soulStrip.label': '✦ 范式',
    'paradigms.soulStrip.extract': '＋提取',
    'paradigms.soulStrip.extracting': '正在为该资产提炼范式…',
    'paradigms.soulStrip.failed': '范式提炼失败',
    'paradigms.soulStrip.retry': '重试',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'zh',
        t: (key: string) => translations[key] ?? key,
    }),
}))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            paradigms: {
                listByAsset: vi.fn(),
                listVersions: vi.fn(),
            },
        },
    }
})

const paradigm: Paradigm = {
    id: '11111111-1111-4111-8111-111111111111',
    owner_id: '22222222-2222-4222-8222-222222222222',
    visibility: 'private',
    target_kind: 'document',
    origin: 'system',
    title: '证据先行的工程叙事',
    summary: '先摆证据，再下结论。',
    body_markdown: '## 定位与理念\n\n断言。[\u8bc1\u636e](/documents/33333333-3333-4333-8333-333333333333)\n\n## 工程惯例\n\n实践。',
    engine: null,
    applicability: '适合工程文档',
    user_edited: false,
    forked_from: null,
    published_version_id: null,
    source_meta: {},
    created_at: '2026-07-15T00:00:00Z',
    updated_at: '2026-07-15T00:00:00Z',
}

const version: ParadigmFrozenVersion = {
    id: '44444444-4444-4444-8444-444444444444',
    paradigm_id: paradigm.id,
    version_no: 3,
    body_markdown: paradigm.body_markdown,
    label: '',
    created_by: paradigm.owner_id,
    created_at: '2026-07-15T00:00:00Z',
}

function renderStrip() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    const rendered = render(
        <QueryClientProvider client={client}>
            <ParadigmSoulStrip
                assetKind="document"
                assetId="33333333-3333-4333-8333-333333333333"
                variant="full"
            />
        </QueryClientProvider>,
    )
    return { ...rendered, client }
}

describe('ParadigmSoulStrip', () => {
    afterEach(() => {
        vi.clearAllMocks()
    })

    it('渲染生成中骨架和说明', async () => {
        vi.mocked(api.paradigms.listByAsset).mockResolvedValue({
            paradigms: [],
            total: 0,
            extraction: { status: 'processing' },
        })

        const { container } = renderStrip()

        expect(await screen.findByText('正在为该资产提炼范式…')).toBeTruthy()
        expect(container.querySelector('[data-state="loading"]')).toBeTruthy()
        expect(container.querySelectorAll('[data-slot="skeleton"], .animate-pulse').length).toBeGreaterThan(0)
    })

    it('渲染失败原因并通过重试重新拉取 by-asset', async () => {
        vi.mocked(api.paradigms.listByAsset).mockResolvedValue({
            paradigms: [],
            total: 0,
            extraction: { status: 'failed', error: '提取任务超时' },
        })

        const { container } = renderStrip()

        expect(await screen.findByText('提取任务超时')).toBeTruthy()
        expect(container.querySelector('[data-state="failed"]')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: '重试' }))
        await waitFor(() => expect(api.paradigms.listByAsset).toHaveBeenCalledTimes(2))
    })

    it('后台轮询失败时优先显示错误与重试', async () => {
        vi.mocked(api.paradigms.listByAsset)
            .mockResolvedValueOnce({
                paradigms: [],
                total: 0,
                extraction: { status: 'processing' },
            })
            .mockRejectedValue(new Error('轮询连接中断'))

        const { client, container } = renderStrip()
        expect(await screen.findByText('正在为该资产提炼范式…')).toBeTruthy()

        await act(async () => {
            await client.refetchQueries({
                queryKey: ['paradigms', 'by-asset', 'document', '33333333-3333-4333-8333-333333333333'],
            })
        })

        expect(await screen.findByText('轮询连接中断')).toBeTruthy()
        expect(screen.getByRole('button', { name: '重试' })).toBeTruthy()
        expect(container.querySelector('[data-state="failed"]')).toBeTruthy()
        expect(screen.queryByText('正在为该资产提炼范式…')).toBeNull()
    })

    it('渲染就绪 chips、出身与版本号', async () => {
        vi.mocked(api.paradigms.listByAsset).mockResolvedValue({
            paradigms: [paradigm],
            total: 1,
            extraction: { status: 'success' },
        })
        vi.mocked(api.paradigms.listVersions).mockResolvedValue({ versions: [version], total: 1 })

        const { container } = renderStrip()

        expect(await screen.findByRole('button', { name: /证据先行的工程叙事.*v3/ })).toBeTruthy()
        // 2026-07-16 高级感重塑：chip 内出身从文字徽章改为彩点（data-origin），文字仅在抽屉头展示。
        expect(container.querySelector('.cs-paradigm-dot[data-origin="system"]')).toBeTruthy()
        const extract = screen.getByRole('link', { name: '＋提取' }) as HTMLAnchorElement
        expect(extract.href).toContain('/paradigms/draft?assets=')
        expect(container.querySelector('[data-state="ready"]')).toBeTruthy()
    })

    it('点击 chip 委托全局速览抽屉打开对应范式', async () => {
        vi.mocked(api.paradigms.listByAsset).mockResolvedValue({
            paradigms: [paradigm],
            total: 1,
            extraction: null,
        })
        vi.mocked(api.paradigms.listVersions).mockResolvedValue({ versions: [version], total: 1 })
        renderStrip()

        fireEvent.click(await screen.findByRole('button', { name: /证据先行的工程叙事.*v3/ }))

        expect(openParadigm).toHaveBeenCalledWith(paradigm.id)
    })
})
