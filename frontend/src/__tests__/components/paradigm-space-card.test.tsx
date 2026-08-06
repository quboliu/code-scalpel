import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ParadigmSpaceCard } from '@/components/paradigms/ParadigmSpaceCard'
import type { ParadigmShelfCardItem } from '@/components/paradigms/ParadigmShelfCard'
import { api, type Paradigm, type ParadigmAssetLink } from '@/lib/api'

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

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            paradigms: {
                listLinks: vi.fn(),
            },
            projects: {
                get: vi.fn(),
            },
            documents: {
                get: vi.fn(),
            },
            diagramSets: {
                get: vi.fn(),
            },
        },
    }
})

const paradigm: Paradigm = {
    id: '11111111-1111-4111-8111-111111111111',
    owner_id: '22222222-2222-4222-8222-222222222222',
    visibility: 'private',
    target_kind: 'codeset',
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

const link: ParadigmAssetLink = {
    id: '33333333-3333-4333-8333-333333333333',
    paradigm_id: paradigm.id,
    asset_kind: 'codeset',
    asset_id: '44444444-4444-4444-8444-444444444444',
    link_origin: 'auto',
    created_by: paradigm.owner_id,
    created_at: '2026-07-15T00:00:00Z',
}

let linkSeq = 0
function makeLink(assetKind: ParadigmAssetLink['asset_kind'], assetId: string): ParadigmAssetLink {
    linkSeq += 1
    return { ...link, id: `link-${linkSeq}`, asset_kind: assetKind, asset_id: assetId }
}

function renderCard(itemOverride?: Partial<ParadigmShelfCardItem>, propsOverride?: { onSelect?: () => void }) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <QueryClientProvider client={queryClient}>
            <ParadigmSpaceCard
                item={{ paradigm, linkCount: 1, currentVersionNo: 3, ...itemOverride }}
                locale="zh"
                t={(key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key)}
                onSelect={propsOverride?.onSelect}
            />
        </QueryClientProvider>,
    )
}

afterEach(() => {
    vi.clearAllMocks()
})

describe('ParadigmSpaceCard', () => {
    it('展开前不拉取 links（懒加载防 N+1），展开后水合实例并直达实例页', async () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [link], total: 1 })
        vi.mocked(api.projects.get).mockResolvedValue({ name: '项目甲' } as Awaited<ReturnType<typeof api.projects.get>>)

        renderCard()
        expect(api.paradigms.listLinks).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { expanded: false }))
        expect(api.paradigms.listLinks).toHaveBeenCalledWith(paradigm.id)

        const instanceLink = await screen.findByRole('link', { name: /项目甲/ })
        expect(instanceLink.getAttribute('href')).toBe(`/codesets/${link.asset_id}`)
    })

    it('头部通过全局速览抽屉打开范式', () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [], total: 0 })
        renderCard()

        fireEvent.click(screen.getByRole('button', { name: /分层架构范式/ }))

        expect(openParadigm).toHaveBeenCalledWith(paradigm.id)
        expect(screen.queryByRole('link', { name: /分层架构范式/ })).toBeNull()
    })

    it('codeset/document/diagram 三类实例均以真实深链抵达', async () => {
        const documentLink = makeLink('document', '55555555-5555-4555-8555-555555555555')
        const diagramLink = makeLink('diagram', '66666666-6666-4666-8666-666666666666')
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [link, documentLink, diagramLink], total: 3 })
        vi.mocked(api.projects.get).mockResolvedValue({ name: '项目甲' } as Awaited<ReturnType<typeof api.projects.get>>)
        vi.mocked(api.documents.get).mockResolvedValue({ title: '文档乙' } as Awaited<ReturnType<typeof api.documents.get>>)
        vi.mocked(api.diagramSets.get).mockResolvedValue({ name: '图集丙' } as Awaited<ReturnType<typeof api.diagramSets.get>>)

        renderCard()
        fireEvent.click(screen.getByRole('button', { expanded: false }))

        expect((await screen.findByRole('link', { name: /项目甲/ })).getAttribute('href')).toBe(
            `/codesets/${link.asset_id}`,
        )
        expect(screen.getByRole('link', { name: /文档乙/ }).getAttribute('href')).toBe(
            `/doc-collections/${documentLink.asset_id}`,
        )
        expect(screen.getByRole('link', { name: /图集丙/ }).getAttribute('href')).toBe(
            `/diagram-sets/${diagramLink.asset_id}`,
        )
    })

    it('展开控制的 aria-controls 指向真实展开容器，aria-expanded 同步', async () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [link], total: 1 })
        vi.mocked(api.projects.get).mockResolvedValue({ name: '项目甲' } as Awaited<ReturnType<typeof api.projects.get>>)

        renderCard()
        const toggle = screen.getByRole('button', { expanded: false })
        const controlsId = toggle.getAttribute('aria-controls')
        expect(controlsId).toBeTruthy()
        // 收起时容器可以不在 DOM，但 controls 引用必须稳定。
        expect(document.getElementById(controlsId as string)).toBeNull()

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        const instanceLink = await screen.findByRole('link', { name: /项目甲/ })
        const region = document.getElementById(controlsId as string)
        expect(region).not.toBeNull()
        expect(region?.contains(instanceLink)).toBe(true)

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(document.getElementById(controlsId as string)).toBeNull()
    })

    it('同页多卡的展开容器 id 全局唯一', () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        const otherParadigm = { ...paradigm, id: '99999999-9999-4999-8999-999999999999', title: '另一范式' }
        render(
            <QueryClientProvider client={queryClient}>
                <ParadigmSpaceCard
                    item={{ paradigm, linkCount: 1 }}
                    locale="zh"
                    t={(key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key)}
                />
                <ParadigmSpaceCard
                    item={{ paradigm: otherParadigm, linkCount: 2 }}
                    locale="zh"
                    t={(key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key)}
                />
            </QueryClientProvider>,
        )

        const toggles = screen.getAllByRole('button', { expanded: false })
        expect(toggles).toHaveLength(2)
        const ids = toggles.map((toggle) => toggle.getAttribute('aria-controls'))
        expect(ids[0]).toBeTruthy()
        expect(ids[1]).toBeTruthy()
        expect(ids[0]).not.toBe(ids[1])
    })

    it('加载中呈现骨架，不误报错态或空态', async () => {
        let resolveLinks!: (value: { links: ParadigmAssetLink[]; total: number }) => void
        vi.mocked(api.paradigms.listLinks).mockImplementation(
            () => new Promise((resolve) => { resolveLinks = resolve }),
        )
        vi.mocked(api.projects.get).mockResolvedValue({ name: '项目甲' } as Awaited<ReturnType<typeof api.projects.get>>)

        const { container } = renderCard()
        fireEvent.click(screen.getByRole('button', { expanded: false }))

        expect(api.paradigms.listLinks).toHaveBeenCalledWith(paradigm.id)
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.queryByRole('link')).toBeNull()
        expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0)

        resolveLinks({ links: [link], total: 1 })
        expect(await screen.findByRole('link', { name: /项目甲/ })).toBeTruthy()
    })

    it('加载失败呈现 role=alert 内联错误，Retry 触发真实 refetch 且保留展开态', async () => {
        vi.mocked(api.paradigms.listLinks).mockRejectedValueOnce(new Error('network down'))

        renderCard()
        const toggle = screen.getByRole('button', { expanded: false })
        fireEvent.click(toggle)

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('paradigms.space.linksError')
        // 失败不伪装为空态。
        expect(screen.queryByText(/linksEmpty/)).toBeNull()
        // 展开状态与容器保留，不被重置。
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        const controlsId = toggle.getAttribute('aria-controls') as string
        expect(document.getElementById(controlsId)).not.toBeNull()

        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [link], total: 1 })
        vi.mocked(api.projects.get).mockResolvedValue({ name: '项目甲' } as Awaited<ReturnType<typeof api.projects.get>>)
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.space.linksRetry' }))

        expect(api.paradigms.listLinks).toHaveBeenCalledTimes(2)
        expect(await screen.findByRole('link', { name: /项目甲/ })).toBeTruthy()
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('卡面摘要剥离 markdown 装饰，仅保留可读文本', () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [], total: 0 })
        renderCard({
            paradigm: {
                ...paradigm,
                summary: '## 核心理念\n\n- **分层** 与 ~~过时~~ `依赖` [文档](https://example.com)',
            },
        })

        expect(screen.getByText('核心理念 分层 与 过时 依赖 文档')).toBeTruthy()
        expect(screen.queryByText(/## 核心理念/)).toBeNull()
        expect(screen.queryByText(/\*\*分层\*\*/)).toBeNull()
        expect(screen.queryByText(/~~过时~~/)).toBeNull()
    })

    it('长摘要默认截断并提供可发现 disclosure，aria 关系正确且不触发速览', () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [], total: 0 })
        const longSummary = '这是一段足够长的范式摘要，用来验证卡面截断与展开交互的行为。'.repeat(5)
        renderCard({ paradigm: { ...paradigm, summary: longSummary } })

        const disclosure = screen.getByRole('button', { name: 'paradigms.shelf.summaryShowMore' })
        // 结构性结果：原生 <button type="button">，且父链上不存在任何 button——
        // 卡头速览 action（覆盖层）是它的同级元素，不是祖先。
        expect(disclosure.tagName).toBe('BUTTON')
        expect(disclosure.getAttribute('type')).toBe('button')
        expect(disclosure.parentElement?.closest('button')).toBeNull()
        expect(disclosure.getAttribute('aria-expanded')).toBe('false')
        const regionId = disclosure.getAttribute('aria-controls')
        expect(regionId).toBeTruthy()
        const region = document.getElementById(regionId as string)
        expect(region).not.toBeNull()
        // 完整已净化摘要始终在 DOM 中；收起时以 line-clamp 截断，不占卡面主高度。
        expect(region?.textContent).toBe(longSummary)
        expect(region?.className).toContain('line-clamp-2')

        // 键盘事件不会泄漏触发卡头速览（原生 button 的 Enter/Space 只激活自身 click）。
        fireEvent.keyDown(disclosure, { key: 'Enter' })
        fireEvent.keyDown(disclosure, { key: ' ' })
        fireEvent.keyUp(disclosure, { key: ' ' })
        expect(openParadigm).not.toHaveBeenCalled()

        fireEvent.click(disclosure)
        // disclosure 交互不得触发卡头速览。
        expect(openParadigm).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'paradigms.shelf.summaryShowLess' }).getAttribute('aria-expanded')).toBe('true')
        expect(region?.className).not.toContain('line-clamp-2')
        expect(region?.textContent).toBe(longSummary)

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.shelf.summaryShowLess' }))
        expect(screen.getByRole('button', { name: 'paradigms.shelf.summaryShowMore' }).getAttribute('aria-expanded')).toBe('false')
        expect(region?.className).toContain('line-clamp-2')
    })

    it('圈选模式：action 覆盖层仍触发 onSelect，同级 disclosure 不触发圈选', () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [], total: 0 })
        const onSelect = vi.fn()
        const longSummary = '这是一段足够长的范式摘要，用来验证卡面截断与展开交互的行为。'.repeat(5)
        renderCard({ paradigm: { ...paradigm, summary: longSummary } }, { onSelect })

        const disclosure = screen.getByRole('button', { name: 'paradigms.shelf.summaryShowMore' })
        expect(disclosure.tagName).toBe('BUTTON')
        expect(disclosure.parentElement?.closest('button')).toBeNull()

        fireEvent.click(disclosure)
        fireEvent.keyDown(disclosure, { key: 'Enter' })
        fireEvent.keyDown(disclosure, { key: ' ' })
        expect(onSelect).not.toHaveBeenCalled()
        expect(openParadigm).not.toHaveBeenCalled()
        expect(
            screen.getByRole('button', { name: 'paradigms.shelf.summaryShowLess' }).getAttribute('aria-expanded'),
        ).toBe('true')

        // 原先可点击区域（整卡 action 覆盖层）仍调用同一 onSelect。
        fireEvent.click(screen.getByRole('button', { name: /分层架构范式/ }))
        expect(onSelect).toHaveBeenCalledTimes(1)
        expect(openParadigm).not.toHaveBeenCalled()
    })

    it('短摘要保持紧凑，不渲染 disclosure', () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [], total: 0 })
        renderCard()

        expect(screen.getByText('按层收敛依赖方向。')).toBeTruthy()
        expect(screen.queryByRole('button', { name: /summaryShow/ })).toBeNull()
    })

    it('摘要净化后为空时，不渲染摘要段落或 disclosure', () => {
        vi.mocked(api.paradigms.listLinks).mockResolvedValue({ links: [], total: 0 })
        const { container } = renderCard({ paradigm: { ...paradigm, summary: '** **' } })

        expect(screen.queryByRole('button', { name: /summaryShow/ })).toBeNull()
        expect(container.querySelector('p')).toBeNull()
    })
})
