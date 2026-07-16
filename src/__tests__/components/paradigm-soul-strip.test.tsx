import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'
import { TooltipProvider } from '@/components/ui/tooltip'
import { api, type Paradigm, type ParadigmFrozenVersion } from '@/lib/api'

vi.mock('@/components/doc-collection/MarkdownView', () => ({
    MarkdownView: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

const translations = vi.hoisted<Record<string, string>>(() => ({
    'paradigms.origin.system': '系统',
    'paradigms.origin.user': '手创',
    'paradigms.origin.fusion': '融合',
    'paradigms.soulStrip.label': '✦ 范式',
    'paradigms.soulStrip.extract': '＋提取',
    'paradigms.soulStrip.extractTooltip': 'S5 开放',
    'paradigms.soulStrip.extracting': '正在为该资产提炼范式…',
    'paradigms.soulStrip.failed': '范式提炼失败',
    'paradigms.soulStrip.retry': '重试',
    'paradigms.soulStrip.close': '关闭',
    'paradigms.soulStrip.sections': '范式分节',
    'paradigms.soulStrip.noSections': '暂无分节',
    'paradigms.soulStrip.emptyBody': '暂无正文',
    'paradigms.soulStrip.viewDetail': '查看详情页',
    'paradigms.soulStrip.createFrom': '以此为参照创作',
    'paradigms.soulStrip.createFromTooltip': 'S4 开放',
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
            <TooltipProvider>
                <ParadigmSoulStrip
                    assetKind="document"
                    assetId="33333333-3333-4333-8333-333333333333"
                    variant="full"
                />
            </TooltipProvider>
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

    it('点击 chip 就地展开分节抽屉和操作区', async () => {
        vi.mocked(api.paradigms.listByAsset).mockResolvedValue({
            paradigms: [paradigm],
            total: 1,
            extraction: null,
        })
        vi.mocked(api.paradigms.listVersions).mockResolvedValue({ versions: [version], total: 1 })
        renderStrip()

        fireEvent.click(await screen.findByRole('button', { name: /证据先行的工程叙事.*v3/ }))

        expect(screen.getByTestId('paradigm-soul-drawer')).toBeTruthy()
        expect(screen.getByRole('link', { name: '定位与理念' })).toBeTruthy()
        expect(screen.getByRole('link', { name: '查看详情页' }).getAttribute('href')).toBe(
            `/paradigms/${paradigm.id}`,
        )
        expect(screen.getByText(/\/doc-collections\/33333333-3333-4333-8333-333333333333/)).toBeTruthy()
        expect((screen.getByRole('button', { name: '以此为参照创作' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('同页多实例使用唯一抽屉与分节 id', async () => {
        vi.mocked(api.paradigms.listByAsset).mockResolvedValue({
            paradigms: [paradigm],
            total: 1,
            extraction: null,
        })
        vi.mocked(api.paradigms.listVersions).mockResolvedValue({ versions: [version], total: 1 })
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
        render(
            <QueryClientProvider client={client}>
                <TooltipProvider>
                    <ParadigmSoulStrip assetKind="document" assetId="asset-one" />
                    <ParadigmSoulStrip assetKind="document" assetId="asset-two" />
                </TooltipProvider>
            </QueryClientProvider>,
        )

        await waitFor(() => {
            expect(screen.getAllByRole('button', { name: /证据先行的工程叙事.*v3/ }).length).toBe(2)
        })
        const chips = screen.getAllByRole('button', { name: /证据先行的工程叙事.*v3/ })
        fireEvent.click(chips[0])
        fireEvent.click(chips[1])

        const drawerIds = screen.getAllByTestId('paradigm-soul-drawer').map((drawer) => drawer.id)
        expect(new Set(drawerIds).size).toBe(2)
        const sectionHrefs = screen.getAllByRole('link', { name: '定位与理念' })
            .map((link) => link.getAttribute('href'))
        expect(new Set(sectionHrefs).size).toBe(2)
    })
})
