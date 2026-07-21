import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Skill } from '@/lib/api'
import TackOverviewPage from '@/app/(dashboard)/tack/page'

const mocks = vi.hoisted(() => ({
    listTools: vi.fn(),
    listSkills: vi.fn(),
    listAllMemories: vi.fn(),
    getConfig: vi.fn(),
    listHooks: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: {
        agent: {
            listTools: mocks.listTools,
            listSkills: mocks.listSkills,
            listAllMemories: mocks.listAllMemories,
            getConfig: mocks.getConfig,
        },
        hooks: { list: mocks.listHooks },
    },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ locale: 'en' }),
}))

// formatDate 打桩为确定性输出，断言不依赖系统 locale/时区
vi.mock('@/lib/utils', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/utils')>()
    return { ...actual, formatDate: vi.fn(() => 'STABLE_DATE') }
})

const TOOLS = { tools: [{ name: 'fs.read', category: 'fs', is_read_only: true }] }
const SKILLS = {
    skills: [
        { id: 's1', name: 'Alpha Freeform', execution_mode: 'freeform', category: 'analysis', updated_at: '2026-07-01T10:00:00Z' } as unknown as Skill,
        { id: 's2', name: 'Beta Strategy', execution_mode: 'strategy', category: 'analysis', updated_at: '2026-07-02T10:00:00Z' } as unknown as Skill,
    ],
}
const MEMORIES = {
    memories: [
        { id: 'm1', title: 'Remember this', kind: 'note', source: 'confirmed', use_count: 3, updated_at: '2026-07-03T10:00:00Z', created_at: '2026-07-01T00:00:00Z' },
    ],
}
const CONFIG = {
    generation: { provider: 'openai', model: 'gpt-x', configured: true },
    embedding: { provider: 'openai', model: 'emb-small', dimensions: 1536 },
    token_stats: { total_input: 10, total_output: 20, by_provider: {} },
    feature_flags: { alpha: true, beta: false },
    config_source: 'env',
}
const HOOKS = { hooks: [{ id: 'h1', event_type: 'PreToolUse', enabled: true, updated_at: '2026-07-04T10:00:00Z' }] }

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <TackOverviewPage />
            </QueryClientProvider>,
        ),
    }
}

beforeEach(() => {
    mocks.listTools.mockReset().mockResolvedValue(TOOLS)
    mocks.listSkills.mockReset().mockResolvedValue(SKILLS)
    mocks.listAllMemories.mockReset().mockResolvedValue(MEMORIES)
    mocks.getConfig.mockReset().mockResolvedValue(CONFIG)
    mocks.listHooks.mockReset().mockResolvedValue(HOOKS)
})
afterEach(() => cleanup())

describe('TackOverview 查询失败', () => {
    it('单个查询失败时页首出现可重试信息条，重试重新调用失败分区的 queryFn', async () => {
        mocks.listHooks.mockReset().mockRejectedValueOnce(new Error('hooks exploded')).mockResolvedValue(HOOKS)
        const { queryClient } = renderPage()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('Some data failed to load')
        expect(alert.textContent).toContain('Hooks')
        expect(alert.textContent).toContain('hooks exploded')

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listHooks).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        expect(await screen.findByText('PreToolUse')).toBeTruthy()
        queryClient.clear()
    })

    it('单个查询失败时其余成功分区照常渲染', async () => {
        mocks.listHooks.mockReset().mockRejectedValue(new Error('hooks exploded'))
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).toBeTruthy()
        // KPI 网格、运行时状态条、最近变更（技能/记忆条目）仍然可见
        expect(screen.getByTestId('tack-kpis')).toBeTruthy()
        expect(screen.getByTestId('tack-runtime')).toBeTruthy()
        expect(await screen.findByText('Beta Strategy')).toBeTruthy()
        expect(screen.getAllByText('Remember this').length).toBeGreaterThan(0)
        queryClient.clear()
    })
})

describe('TackOverview 深链与日期', () => {
    it('strategy KPI 与最近变更 strategy 条目均直链 /tack/skills?mode=strategy', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('Beta Strategy')

        const strategyLinks = screen.getAllByRole('link').filter((a) => a.getAttribute('href') === '/tack/skills?mode=strategy')
        expect(strategyLinks.length).toBe(2)
        expect(strategyLinks.some((a) => a.textContent?.includes('Workflows'))).toBe(true)
        expect(strategyLinks.some((a) => a.textContent?.includes('Beta Strategy'))).toBe(true)
        queryClient.clear()
    })

    it('Feature flags KPI 链接 /tack/llm#flags', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('Beta Strategy')

        const flagsLink = screen.getAllByRole('link').find((a) => a.getAttribute('href') === '/tack/llm#flags')
        expect(flagsLink).toBeTruthy()
        expect(flagsLink?.textContent).toContain('Feature flags')
        expect(flagsLink?.textContent).toContain('1/2')
        queryClient.clear()
    })

    it('最近变更时间戳走 formatDate（确定性桩输出），不使用浏览器原生 locale 串', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('Beta Strategy')

        const recent = screen.getByTestId('tack-recent')
        const stamps = within(recent).getAllByText('STABLE_DATE')
        expect(stamps.length).toBeGreaterThan(0)
        // 原生 toLocaleString 形态（如 "7/2/2026"）不得出现
        expect(within(recent).queryByText(/\d{1,2}\/\d{1,2}\/\d{4}/)).toBeNull()
        queryClient.clear()
    })
})

describe('TackOverview 初始加载', () => {
    it('查询 pending 时 KPI 渲染 busy 骨架而非 0/—', async () => {
        mocks.listTools.mockReset().mockReturnValue(new Promise(() => {}))
        const { queryClient } = renderPage()

        await waitFor(() => {
            const kpis = screen.getByTestId('tack-kpis')
            expect(within(kpis).getAllByTestId('stat-tile-skeleton').length).toBeGreaterThan(0)
        })
        const kpis = screen.getByTestId('tack-kpis')
        expect(within(kpis).getAllByTestId('stat-tile-skeleton').some((s) => s.parentElement?.getAttribute('aria-busy') === 'true')).toBe(true)
        queryClient.clear()
    })
})
