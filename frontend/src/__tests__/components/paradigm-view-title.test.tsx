import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ParadigmViewTitle } from '@/components/paradigms/ParadigmViewTitle'
import { api, type ParadigmAssetKind } from '@/lib/api'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        t: (key: string) => key === 'paradigms.moduleLabel' ? '范式' : key,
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
                list: vi.fn(),
            },
        },
    }
})

function renderTitle({
    kind,
    active,
    instanceLabel,
}: {
    kind: ParadigmAssetKind
    active: 'instances' | 'paradigms'
    instanceLabel: string
}) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    return render(
        <QueryClientProvider client={queryClient}>
            <ParadigmViewTitle
                kind={kind}
                active={active}
                instanceLabel={instanceLabel}
                instanceCount={119}
            />
        </QueryClientProvider>,
    )
}

describe('ParadigmViewTitle', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        vi.mocked(api.paradigms.list).mockResolvedValue({ paradigms: [], total: 12 })
    })

    it('以唯一 h1 标记 active 侧，并把非 active 侧链接到镜像页面', () => {
        const instancesView = renderTitle({
            kind: 'document',
            active: 'instances',
            instanceLabel: '文章',
        })

        expect(screen.getByRole('heading', { level: 1, name: '文章' })).toBeTruthy()
        expect(screen.getByRole('link', { name: '范式' }).getAttribute('href')).toBe('/paradigms/document')
        expect(instancesView.container.querySelectorAll('h1')).toHaveLength(1)

        instancesView.unmount()

        const paradigmsView = renderTitle({
            kind: 'codeset',
            active: 'paradigms',
            instanceLabel: '代码集',
        })

        expect(screen.getByRole('heading', { level: 1, name: '范式' })).toBeTruthy()
        expect(screen.getByRole('link', { name: '代码集' }).getAttribute('href')).toBe('/codesets')
        expect(paradigmsView.container.querySelectorAll('h1')).toHaveLength(1)
    })

    it('渲染 API 返回的范式总数，且标题中不含星形字符', async () => {
        const { container } = renderTitle({
            kind: 'diagram',
            active: 'instances',
            instanceLabel: '图谱集',
        })

        expect(await screen.findByText('12')).toBeTruthy()
        expect(api.paradigms.list).toHaveBeenCalledWith({ target_kind: 'diagram' })
        expect(container.textContent).not.toContain('✦')
    })
})
