import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ParadigmSpacePage } from '@/modules/paradigms/pages/space-page'
import type { Paradigm, ParadigmAssetKind } from '@/lib/api'

/* T8-J / P21—P23（仅桌面）范式空间页契约测试：
   P21 #1 SearchInput 顶行（独立 clear label）/#2 SelectionActionBar 文档流
   （真实计数/清除/<2 disabled/aria-pressed/融合 href 与 storage-error 契约）/
   #4 提取范式次级入口（真实实例列表，不放假链接）/#6 --topbar-h；
   P22 #1 engine facet 非文字图标 /#2 engine 段提首 /单 engine 隐藏；
   P23 document 无 engine 段；空态按 kind 精准引导；筛选后选择剪枝。 */

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    toastError: vi.fn(),
    openParadigm: vi.fn(),
    list: vi.fn(),
    listVersions: vi.fn(),
    listLinks: vi.fn(),
    projectsList: vi.fn(),
    docCollectionsList: vi.fn(),
    docCollectionsListDocuments: vi.fn(),
    diagramSetsList: vi.fn(),
    urlWithinBudget: true,
    writeFails: false,
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push }),
}))

const translations: Record<string, string> = {
    'paradigms.moduleLabel': 'Paradigms',
    'paradigms.instanceLabel.codeset': 'Codesets',
    'paradigms.instanceLabel.document': 'Articles',
    'paradigms.instanceLabel.diagram': 'Diagram sets',
    'paradigms.targetKind.codeset': 'Codeset',
    'paradigms.targetKind.document': 'Document',
    'paradigms.targetKind.diagram': 'Diagram set',
    'paradigms.origin.system': 'System',
    'paradigms.origin.user': 'Handmade',
    'paradigms.origin.fusion': 'Fusion',
    'paradigms.actions.cancel': 'Cancel',
    'paradigms.actions.fuse': 'Fuse',
    'paradigms.actions.retry': 'Retry',
    'paradigms.filters.sectionOrigin': 'Origin',
    'paradigms.filters.sectionVisibility': 'Visibility',
    'paradigms.filters.private': 'Private',
    'paradigms.filters.public': 'Public',
    'paradigms.filters.sectionBinding': 'Linked instances',
    'paradigms.filters.bound': 'Linked',
    'paradigms.filters.unbound': 'Unlinked',
    'paradigms.filters.sectionCuration': 'Curation',
    'paradigms.filters.edited': 'Hand-edited',
    'paradigms.filters.auto': 'Auto-generated',
    'paradigms.filters.sectionVersion': 'Version',
    'paradigms.filters.iterated': 'Iterated v2+',
    'paradigms.filters.initial': 'Initial v1',
    'paradigms.filters.sectionEngine': 'Engine',
    'paradigms.filters.searchPlaceholder': 'Filter paradigms...',
    'paradigms.filters.sortRecent': 'Recently updated',
    'paradigms.filters.sortLinks': 'Most linked',
    'paradigms.filters.sortTitle': 'Title',
    'paradigms.filters.emptyMatched': 'No paradigms match your filters.',
    'paradigms.shelf.searchLabel': 'Search paradigms by title or summary',
    'paradigms.shelf.clearSearch': 'Clear search',
    'paradigms.shelf.sortLabel': 'Sort paradigms',
    'paradigms.shelf.selectionBarLabel': 'Fusion selection actions',
    'paradigms.shelf.selectedCount': '{count} selected',
    'paradigms.shelf.clearSelection': 'Clear',
    'paradigms.shelf.fuseSelected': '⇌ Fuse {count} paradigms',
    'paradigms.shelf.selectForFusion': 'Select {title} to fuse',
    'paradigms.shelf.deselectForFusion': 'Deselect {title}',
    'paradigms.shelf.open': 'Open paradigm {title}',
    'paradigms.shelf.linkCount': '⇄ {count} linked',
    'paradigms.shelf.version': 'v{version}',
    'paradigms.shelf.errorTitle': 'Paradigm shelf failed to load',
    'paradigms.shelf.errorDescription': 'Your paradigms are temporarily unavailable. Please try again.',
    'paradigms.fusion.selectionHandoffError': 'Selection too large to hand off',
    'paradigms.space.emptyTitle': 'No {kind} paradigms yet',
    'paradigms.space.emptyAction': 'Browse {kind}',
    'paradigms.space.extractAction': 'Extract paradigms',
    'paradigms.space.emptyGuidance.codeset': 'Go to your codesets, circle-select instances and distill your first paradigm.',
    'paradigms.space.emptyGuidance.diagram': 'Head to Diagram sets, circle-select diagram sets and distill your first diagram paradigm.',
    'paradigms.space.emptyGuidance.document': 'Head to your document library, circle-select documents and distill your first writing paradigm.',
    'paradigms.space.expandLinks': '⇄ Linked instances ({count})',
    'paradigms.space.linksEmpty': 'No linked instances yet',
    'paradigms.space.linksError': 'Failed to load linked instances. Please try again.',
    'workbench.picker.filters': 'Filters',
    'workbench.picker.clearN': 'Clear {count}',
    'workbench.picker.clearFilters': 'Clear filters',
}

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => {
            const template = translations[key] ?? key
            if (!vars) return template
            return template.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`))
        },
    }),
}))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            paradigms: {
                ...actual.api.paradigms,
                list: mocks.list,
                listVersions: mocks.listVersions,
                listLinks: mocks.listLinks,
            },
            projects: {
                ...actual.api.projects,
                list: mocks.projectsList,
            },
            docCollections: {
                ...actual.api.docCollections,
                list: mocks.docCollectionsList,
                listDocuments: mocks.docCollectionsListDocuments,
            },
            diagramSets: {
                ...actual.api.diagramSets,
                list: mocks.diagramSetsList,
            },
        },
    }
})

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: mocks.toastError },
}))

// 速览抽屉是全局浮层（本页只经 useParadigmPeek 触发 openParadigm）；抽屉本体行为由其专属测试覆盖。
vi.mock('@/components/paradigms/ParadigmPeekDrawer', () => ({
    useParadigmPeek: () => ({ openParadigm: mocks.openParadigm }),
    ParadigmPeekProvider: ({ children }: { children: ReactNode }) => children,
    ParadigmPeekDrawer: () => null,
}))

// 融合交接双通道的真实逻辑保留在 fusion-navigation；这里只控两个边界开关模拟 storage 失败路径。
vi.mock('@/modules/paradigms/selection-handoff', async () => {
    const actual = await vi.importActual<typeof import('@/modules/paradigms/selection-handoff')>(
        '@/modules/paradigms/selection-handoff',
    )
    return {
        ...actual,
        encodedUrlWithinBudget: () => mocks.urlWithinBudget,
        writeSelection: (kind: string, ids: string[]) => {
            if (mocks.writeFails) throw new Error('storage denied')
            return actual.writeSelection(kind as never, ids)
        },
    }
})

let seq = 0
function makeParadigm(overrides: Partial<Paradigm> = {}): Paradigm {
    seq += 1
    return {
        id: `p-${seq}`,
        owner_id: 'owner-1',
        visibility: 'private',
        target_kind: 'codeset',
        origin: 'user',
        title: `Paradigm ${seq}`,
        summary: '',
        body_markdown: 'body',
        engine: null,
        applicability: '',
        user_edited: false,
        forked_from: null,
        published_version_id: null,
        source_meta: {},
        created_at: '2026-07-01T00:00:00Z',
        updated_at: '2026-07-01T00:00:00Z',
        ...overrides,
    }
}

function renderPage(kind: ParadigmAssetKind) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    return render(
        <QueryClientProvider client={queryClient}>
            <ParadigmSpacePage kind={kind} />
        </QueryClientProvider>,
    )
}

const INSTANCE_HREF: Record<ParadigmAssetKind, string> = {
    codeset: '/codesets',
    diagram: '/diagram-sets',
    document: '/doc-collections',
}

describe('paradigms 范式空间 T8-J / P21—P23', () => {
    beforeEach(() => {
        mocks.push.mockClear()
        mocks.toastError.mockClear()
        mocks.openParadigm.mockClear()
        mocks.urlWithinBudget = true
        mocks.writeFails = false
        mocks.list.mockReset().mockResolvedValue({ paradigms: [], total: 0 })
        mocks.listVersions.mockReset().mockResolvedValue({ versions: [], total: 0 })
        mocks.listLinks.mockReset().mockResolvedValue({ links: [], total: 0 })
        mocks.projectsList.mockReset().mockResolvedValue({ projects: [], total: 0 })
        mocks.docCollectionsList.mockReset().mockResolvedValue({
            collections: [{ id: 'dc-default', slug: 'default' }],
            total: 1,
        })
        mocks.docCollectionsListDocuments.mockReset().mockResolvedValue({ documents: [], total: 0 })
        mocks.diagramSetsList.mockReset().mockResolvedValue({ items: [], total: 0 })
    })

    afterEach(() => cleanup())

    it.each(['codeset', 'diagram', 'document'] as const)(
        'P21 #1/#4/#6：%s 顶行收编 SearchInput/排序 Select，提取入口指向真实实例列表',
        async (kind) => {
            mocks.list.mockResolvedValue({
                paradigms: [makeParadigm({ id: 'pa', title: 'Alpha', target_kind: kind })],
                total: 1,
            })
            const { container } = renderPage(kind)

            expect(await screen.findByText('Alpha')).toBeTruthy()

            // canonical SearchInput：searchbox 角色 + 独立可访问 clear label（值非空时出现清除钮）
            const searchbox = screen.getByRole('searchbox', { name: 'Search paradigms by title or summary' })
            fireEvent.change(searchbox, { target: { value: 'a' } })
            expect(screen.getByRole('button', { name: 'Clear search' })).toBeTruthy()
            fireEvent.change(searchbox, { target: { value: '' } })

            // 排序 Select token 化（ui/Select），不再裸 .cs-select
            expect(screen.getByRole('combobox', { name: 'Sort paradigms' })).toBeTruthy()
            expect(container.querySelector('.cs-select')).toBeNull()

            // 融合模式开关带 aria-pressed
            expect(screen.getByRole('button', { name: 'Fuse' }).getAttribute('aria-pressed')).toBe('false')

            // 「提取范式」次级入口：真实实例列表链接，非假链接
            const extract = screen.getByRole('link', { name: /Extract paradigms/ })
            expect(extract.getAttribute('href')).toBe(INSTANCE_HREF[kind])

            // FilterRail 消费 --topbar-h，不残留 7rem 魔数
            const rail = container.querySelector('aside')
            expect(rail?.className).toContain('var(--topbar-h)')
            expect(rail?.className).not.toContain('7rem')
        },
    )

    it.each([
        ['codeset', 'No Codeset paradigms yet', 'Go to your codesets', 'Browse Codeset'],
        ['diagram', 'No Diagram set paradigms yet', 'Head to Diagram sets', 'Browse Diagram set'],
        ['document', 'No Document paradigms yet', 'Head to your document library', 'Browse Document'],
    ] as const)(
        'P22 #6 / P23 #6：%s 空态按 kind 精准引导到真实实例入口',
        async (kind, emptyTitle, guidance, actionLabel) => {
            renderPage(kind)

            expect(await screen.findByText(emptyTitle)).toBeTruthy()
            expect(screen.getByText(new RegExp(guidance))).toBeTruthy()

            const cta = screen.getByRole('link', { name: actionLabel })
            expect(cta.getAttribute('href')).toBe(INSTANCE_HREF[kind])

            // 空态不出「提取范式」次级入口（非空态页头才有）
            expect(screen.queryByRole('link', { name: /Extract paradigms/ })).toBeNull()
        },
    )

    it('P21 #1：搜索过滤与独立清除按钮恢复原列表', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha' }),
                makeParadigm({ id: 'pb', title: 'Beta' }),
                makeParadigm({ id: 'pc', title: 'Gamma' }),
            ],
            total: 3,
        })
        renderPage('codeset')
        await screen.findByText('Gamma')

        const searchbox = screen.getByRole('searchbox', { name: 'Search paradigms by title or summary' })
        fireEvent.change(searchbox, { target: { value: 'alpha' } })
        expect(screen.queryByText('Beta')).toBeNull()
        expect(screen.getByText('Alpha')).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
        expect((searchbox as HTMLInputElement).value).toBe('')
        expect(screen.getByText('Beta')).toBeTruthy()
        expect(screen.getByText('Gamma')).toBeTruthy()
    })

    it('facet 同段 OR / 跨段 AND，计数始终是全量列表口径（partial counts 不缩水）', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha', origin: 'system', visibility: 'private' }),
                makeParadigm({ id: 'pb', title: 'Beta', origin: 'user', visibility: 'public' }),
                makeParadigm({ id: 'pc', title: 'Cappa', origin: 'fusion', visibility: 'private' }),
                makeParadigm({ id: 'pd', title: 'Delta', origin: 'system', visibility: 'public' }),
            ],
            total: 4,
        })
        renderPage('codeset')
        await screen.findByText('Delta')

        // 同段 OR：System + Fusion → a/c/d
        fireEvent.click(screen.getByRole('button', { name: /^System/ }))
        fireEvent.click(screen.getByRole('button', { name: /^Fusion/ }))
        expect(screen.getByText('Alpha')).toBeTruthy()
        expect(screen.getByText('Cappa')).toBeTruthy()
        expect(screen.getByText('Delta')).toBeTruthy()
        expect(screen.queryByText('Beta')).toBeNull()

        // 计数不被当前筛选缩水：Public 仍是全量口径 2
        const publicFacet = screen.getByRole('button', { name: /^Public/ })
        expect(publicFacet.textContent).toContain('2')

        // 跨段 AND：+ Public → 只剩 d
        fireEvent.click(publicFacet)
        expect(screen.getByText('Delta')).toBeTruthy()
        expect(screen.queryByText('Alpha')).toBeNull()
        expect(screen.queryByText('Cappa')).toBeNull()
    })

    it('P21 #2：选择操作条真实计数/aria/清除，融合 href 契约不变', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha' }),
                makeParadigm({ id: 'pb', title: 'Beta' }),
            ],
            total: 2,
        })
        renderPage('codeset')
        await screen.findByText('Beta')

        // 非选择模式：卡片仍打开既有 peek
        fireEvent.click(screen.getByRole('button', { name: 'Open paradigm Alpha' }))
        expect(mocks.openParadigm).toHaveBeenCalledWith('pa')

        // 进入选择模式：aria-pressed 翻转
        const toggle = screen.getByRole('button', { name: 'Fuse' })
        expect(toggle.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(toggle)
        expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('aria-pressed')).toBe('true')

        // 选一项：操作条出现、真实计数、主操作 <2 disabled
        fireEvent.click(screen.getByRole('button', { name: 'Select Alpha to fuse' }))
        expect(screen.getByRole('region', { name: 'Fusion selection actions' }).textContent).toContain('1 selected')
        expect(screen.getByRole('button', { name: '⇌ Fuse 1 paradigms' })).toHaveProperty('disabled', true)
        expect(screen.getByRole('button', { name: 'Deselect Alpha' })).toBeTruthy()

        // 第二项：主操作可用，融合深链契约不变（from 指向本 kind 空间页）
        fireEvent.click(screen.getByRole('button', { name: 'Select Beta to fuse' }))
        expect(screen.getByRole('region', { name: 'Fusion selection actions' }).textContent).toContain('2 selected')
        fireEvent.click(screen.getByRole('button', { name: '⇌ Fuse 2 paradigms' }))
        expect(mocks.push).toHaveBeenCalledWith('/paradigms/fuse?ids=pa%2Cpb&from=%2Fparadigms%2Fcodeset')
        expect(mocks.toastError).not.toHaveBeenCalled()

        // 清除：操作条隐藏
        fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
        expect(screen.queryByRole('region', { name: 'Fusion selection actions' })).toBeNull()
    })

    it('P21 #2：storage 失败只 toast，不导航、不清空选择', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha' }),
                makeParadigm({ id: 'pb', title: 'Beta' }),
            ],
            total: 2,
        })
        renderPage('codeset')
        await screen.findByText('Beta')

        fireEvent.click(screen.getByRole('button', { name: 'Fuse' }))
        fireEvent.click(screen.getByRole('button', { name: 'Select Alpha to fuse' }))
        fireEvent.click(screen.getByRole('button', { name: 'Select Beta to fuse' }))

        // 强制走 storage 通道且写入被拒 → storage-unavailable
        mocks.urlWithinBudget = false
        mocks.writeFails = true
        fireEvent.click(screen.getByRole('button', { name: '⇌ Fuse 2 paradigms' }))

        expect(mocks.toastError).toHaveBeenCalledWith('Selection too large to hand off')
        expect(mocks.push).not.toHaveBeenCalled()
        // 选择保留：操作条仍在、计数不变
        expect(screen.getByRole('region', { name: 'Fusion selection actions' }).textContent).toContain('2 selected')
    })

    it('筛选/搜索导致选项不可见时剪除选择，不留下隐藏的融合选择', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha' }),
                makeParadigm({ id: 'pb', title: 'Beta' }),
            ],
            total: 2,
        })
        renderPage('codeset')
        await screen.findByText('Beta')

        fireEvent.click(screen.getByRole('button', { name: 'Fuse' }))
        fireEvent.click(screen.getByRole('button', { name: 'Select Alpha to fuse' }))
        expect(screen.getByRole('region', { name: 'Fusion selection actions' })).toBeTruthy()

        // 搜索把 Alpha 滤掉 → 选择被剪除，操作条消失
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search paradigms by title or summary' }), {
            target: { value: 'beta' },
        })
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Fusion selection actions' })).toBeNull())
        expect(screen.queryByText('Alpha')).toBeNull()
    })

    it('P22 #1/#2：diagram 的 engine 段提首且带稳定非文字图标，可筛选', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha', target_kind: 'diagram', engine: 'Mermaid' }),
                makeParadigm({ id: 'pb', title: 'Beta', target_kind: 'diagram', engine: 'D2' }),
                makeParadigm({ id: 'pc', title: 'Cappa', target_kind: 'diagram', engine: 'Mermaid' }),
                makeParadigm({ id: 'pd', title: 'Delta', target_kind: 'diagram', engine: null }),
            ],
            total: 4,
        })
        const { container } = renderPage('diagram')
        await screen.findByText('Delta')

        // engine 段为 filter rail 首段
        const firstSection = container.querySelector('section')
        expect(firstSection?.textContent).toContain('Engine')

        // 非纯文字的稳定图标：每个 engine facet 带 data-engine-icon 色点，配色与 ENGINE_META 同源
        const d2Facet = screen.getByRole('button', { name: /^D2/ })
        const d2Icon = d2Facet.querySelector('[data-engine-icon="D2"]')
        expect(d2Icon?.className).toContain('bg-sky-500')
        const mermaidFacet = screen.getByRole('button', { name: /^Mermaid/ })
        expect(mermaidFacet.querySelector('[data-engine-icon="Mermaid"]')?.className).toContain('bg-purple-500')

        // engine facet 计数真实且可筛选
        expect(mermaidFacet.textContent).toContain('2')
        fireEvent.click(d2Facet)
        expect(screen.getByText('Beta')).toBeTruthy()
        expect(screen.queryByText('Alpha')).toBeNull()
        expect(screen.queryByText('Delta')).toBeNull()
    })

    it('P22：只有一个有效 engine 时 engine 段不空挂', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha', target_kind: 'diagram', engine: 'Mermaid' }),
                makeParadigm({ id: 'pc', title: 'Cappa', target_kind: 'diagram', engine: 'Mermaid' }),
                makeParadigm({ id: 'pd', title: 'Delta', target_kind: 'diagram', engine: null }),
            ],
            total: 3,
        })
        const { container } = renderPage('diagram')
        await screen.findByText('Delta')

        expect(screen.queryByText('Engine')).toBeNull()
        // 首段退化为 origin
        expect(container.querySelector('section')?.textContent).toContain('Origin')
    })

    it('P23：document kind 无 engine 段（即便数据带 engine 值）', async () => {
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha', target_kind: 'document', engine: 'Mermaid' }),
                makeParadigm({ id: 'pb', title: 'Beta', target_kind: 'document', engine: 'D2' }),
            ],
            total: 2,
        })
        renderPage('document')
        await screen.findByText('Beta')

        expect(screen.queryByText('Engine')).toBeNull()
        // 五段通用 facet 仍在
        for (const title of ['Origin', 'Visibility', 'Linked instances', 'Curation', 'Version']) {
            expect(screen.getByText(title)).toBeTruthy()
        }
    })

    it('loading 骨架真实（非伪 0 值）；error 可重试恢复；filter-empty 可一键清除', async () => {
        let releaseList: (value: { paradigms: Paradigm[]; total: number }) => void = () => {}
        mocks.list.mockImplementation(
            () =>
                new Promise((resolve) => {
                    releaseList = resolve
                }),
        )
        const { container, unmount } = renderPage('codeset')

        // loading：骨架占位，不出现空态/假计数
        await waitFor(() => expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0))
        expect(screen.queryByText(/No Codeset paradigms yet/)).toBeNull()
        unmount()

        // error：错误块 + 真实错误消息 + 重试恢复
        mocks.list.mockReset().mockRejectedValue(new Error('network down'))
        renderPage('codeset')
        expect(await screen.findByText('Paradigm shelf failed to load')).toBeTruthy()
        expect(screen.getByText('network down')).toBeTruthy()

        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pa', title: 'Alpha' }),
                makeParadigm({ id: 'pb', title: 'Beta' }),
            ],
            total: 2,
        })
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByText('Beta')).toBeTruthy()

        // filter-empty：搜索无命中 → 诚实空态 + 清除后恢复
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search paradigms by title or summary' }), {
            target: { value: 'zzz' },
        })
        expect(await screen.findByText('No paradigms match your filters.')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
        expect(screen.getByText('Alpha')).toBeTruthy()
        expect(screen.getByText('Beta')).toBeTruthy()
    })
})
