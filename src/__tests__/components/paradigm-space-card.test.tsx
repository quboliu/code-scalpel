import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ParadigmSpaceCard } from '@/components/paradigms/ParadigmSpaceCard'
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

function renderCard() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <QueryClientProvider client={queryClient}>
            <ParadigmSpaceCard
                item={{ paradigm, linkCount: 1, currentVersionNo: 3 }}
                locale="zh"
                t={(key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key)}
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
})
