import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Hook } from '@/lib/api'
import HooksPage from '@/app/(dashboard)/tack/hooks/page'

const mocks = vi.hoisted(() => ({
    list: vi.fn(),
    update: vi.fn(),
    formatDate: vi.fn((value: string) => `formatted:${value}`),
}))

vi.mock('@/lib/api', () => ({ api: { hooks: { list: mocks.list, update: mocks.update } } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'tack.hooks.loadErrorTitle': 'Failed to load hooks',
            'tack.hooks.loadErrorDescription': 'The hook list could not be retrieved.',
            'common.retry': 'Retry',
        } as Record<string, string>)[key] ?? key,
    }),
}))
// 保留真实 cn 等工具，仅钉住 formatDate 输出，避免依赖系统 locale/时区。
vi.mock('@/lib/utils', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/utils')>()
    return { ...actual, formatDate: mocks.formatDate }
})
// 确定性 Virtuoso 替身：直接渲染全部行，行内容与真实 itemContent 一致。
vi.mock('react-virtuoso', () => ({
    Virtuoso: ({ data, itemContent }: { data: Hook[]; itemContent: (index: number, item: Hook) => React.ReactNode }) => (
        <div data-testid="virtuoso">
            {data.map((item, index) => (
                <div key={item.id}>{itemContent(index, item)}</div>
            ))}
        </div>
    ),
}))

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <HooksPage />
            </QueryClientProvider>,
        ),
    }
}

function makeHook(overrides: Partial<Hook> & { id: string }): Hook {
    return {
        owner_id: 'owner-1',
        event_type: 'artifact.created',
        target: 'skill',
        target_id: 'skill-1',
        filter: '',
        enabled: true,
        last_triggered_at: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}

const hooks = [
    makeHook({ id: 'hook-1', event_type: 'artifact.created', target_id: 'skill-1' }),
    makeHook({ id: 'hook-2', event_type: 'run.failed', target_id: 'skill-2' }),
]

const mixedHooks = [
    ...hooks,
    makeHook({ id: 'hook-3', event_type: 'schedule.tick', target: 'script', target_id: 'script-9', enabled: false }),
]

describe('HooksPage query states', () => {
    beforeEach(() => {
        mocks.list.mockReset().mockResolvedValue({ hooks: [] })
        mocks.update.mockReset().mockResolvedValue({})
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('shows a retryable error instead of a false empty state', async () => {
        mocks.list.mockRejectedValueOnce(new Error('hooks exploded')).mockResolvedValueOnce({ hooks: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load hooks')).not.toBeNull()
        expect(screen.queryByText('No hooks yet')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })

    it('only marks the clicked row pending', async () => {
        let resolveUpdate: (() => void) | undefined
        mocks.list.mockResolvedValue({ hooks })
        mocks.update.mockImplementation(() => new Promise<void>((resolve) => {
            resolveUpdate = resolve
        }))
        const { queryClient } = renderPage()
        const actions = await screen.findAllByRole('button', { name: 'Disable' }) as HTMLButtonElement[]

        fireEvent.click(actions[0])
        await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('hook-1', { enabled: false }))
        await waitFor(() => expect(actions[0].disabled).toBe(true))
        expect(actions[1].disabled).toBe(false)

        await act(async () => resolveUpdate?.())
        await waitFor(() => expect(actions[0].disabled).toBe(false))
        queryClient.clear()
    })
})

describe('HooksPage search (P29 #5)', () => {
    beforeEach(() => {
        mocks.list.mockReset().mockResolvedValue({ hooks: mixedHooks })
        mocks.update.mockReset().mockResolvedValue({})
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('consumes the shared SearchInput with localized name, placeholder and clear button', async () => {
        const { queryClient } = renderPage()
        const searchbox = await screen.findByRole('searchbox', { name: 'Search hooks' })
        expect(searchbox.getAttribute('placeholder')).toBe('Search hooks...')
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull()

        fireEvent.change(searchbox, { target: { value: 'run.failed' } })
        const clearButton = await screen.findByRole('button', { name: 'Clear search' })
        fireEvent.click(clearButton)
        await waitFor(() => expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe(''))
        queryClient.clear()
    })

    it('filters rows across event_type/target/target_id and keeps counts accurate', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('schedule.tick')

        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'script-9' } })
        await waitFor(() => {
            expect(screen.queryByText('artifact.created')).toBeNull()
            expect(screen.queryByText('run.failed')).toBeNull()
            expect(screen.getByText('schedule.tick')).not.toBeNull()
        })
        expect(screen.getByText('1 / 3 hook')).not.toBeNull()

        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'artifact.created' } })
        await waitFor(() => {
            expect(screen.getByText('artifact.created')).not.toBeNull()
            expect(screen.queryByText('schedule.tick')).toBeNull()
        })
        queryClient.clear()
    })
})

describe('HooksPage status facets (P29 #3)', () => {
    beforeEach(() => {
        mocks.list.mockReset().mockResolvedValue({ hooks: mixedHooks })
        mocks.update.mockReset().mockResolvedValue({})
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('renders all/enabled/disabled facets with aria-pressed and filters rows', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('schedule.tick')

        const allPill = screen.getByRole('button', { name: 'All3' })
        const enabledPill = screen.getByRole('button', { name: 'Enabled2' })
        const disabledPill = screen.getByRole('button', { name: 'Disabled1' })
        expect(allPill.getAttribute('aria-pressed')).toBe('true')
        expect(enabledPill.getAttribute('aria-pressed')).toBe('false')
        expect(disabledPill.getAttribute('aria-pressed')).toBe('false')

        fireEvent.click(disabledPill)
        await waitFor(() => {
            expect(screen.queryByText('artifact.created')).toBeNull()
            expect(screen.queryByText('run.failed')).toBeNull()
            expect(screen.getByText('schedule.tick')).not.toBeNull()
        })
        expect(disabledPill.getAttribute('aria-pressed')).toBe('true')
        expect(allPill.getAttribute('aria-pressed')).toBe('false')

        fireEvent.click(enabledPill)
        await waitFor(() => {
            expect(screen.getByText('artifact.created')).not.toBeNull()
            expect(screen.queryByText('schedule.tick')).toBeNull()
        })
        expect(enabledPill.getAttribute('aria-pressed')).toBe('true')
        queryClient.clear()
    })

    it('keeps facet counts accurate after a search is applied', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('schedule.tick')

        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'skill' } })
        await waitFor(() => expect(screen.getByRole('button', { name: 'All2' })).not.toBeNull())
        expect(screen.getByRole('button', { name: 'Enabled2' })).not.toBeNull()
        expect(screen.getByRole('button', { name: 'Disabled0' })).not.toBeNull()
        queryClient.clear()
    })

    it('shows textual row status for enabled and disabled hooks', async () => {
        const { queryClient } = renderPage()
        await screen.findByText('schedule.tick')

        const enabledRow = screen.getByText('artifact.created').closest('div[class*="border-b"]') as HTMLElement
        expect(within(enabledRow).getByText('Enabled')).not.toBeNull()
        const disabledRow = screen.getByText('schedule.tick').closest('div[class*="border-b"]') as HTMLElement
        expect(within(disabledRow).getByText('Disabled')).not.toBeNull()
        // 装饰点不进入可访问树
        expect(enabledRow.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0)
        queryClient.clear()
    })
})

describe('HooksPage last-triggered formatting (P29 #4)', () => {
    beforeEach(() => {
        mocks.list.mockReset().mockResolvedValue({
            hooks: [makeHook({ id: 'hook-1', last_triggered_at: '2026-07-01T12:34:56Z' })],
        })
        mocks.update.mockReset().mockResolvedValue({})
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('uses formatDate(iso, locale) instead of raw slice formatting', async () => {
        const { queryClient } = renderPage()
        expect(await screen.findByText(/formatted:2026-07-01T12:34:56Z/)).not.toBeNull()
        expect(screen.queryByText(/2026-07-01T12:34:56(?!Z)/)).toBeNull()
        expect(mocks.formatDate).toHaveBeenCalledWith('2026-07-01T12:34:56Z', 'en')
        queryClient.clear()
    })

    it('keeps the never label for hooks that never triggered', async () => {
        mocks.list.mockReset().mockResolvedValue({ hooks: [makeHook({ id: 'hook-1' })] })
        const { queryClient } = renderPage()
        expect(await screen.findByText(/never/)).not.toBeNull()
        expect(mocks.formatDate).not.toHaveBeenCalled()
        queryClient.clear()
    })
})

describe('HooksPage toggle failure inline retry (P29 #6)', () => {
    beforeEach(() => {
        mocks.list.mockReset().mockResolvedValue({ hooks })
        mocks.update.mockReset()
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('shows a row-scoped inline alert on toggle failure, retries the same hook, and clears on success', async () => {
        mocks.update
            .mockRejectedValueOnce(new Error('toggle exploded'))
            .mockResolvedValueOnce({})
        const { queryClient } = renderPage()
        const actions = await screen.findAllByRole('button', { name: 'Disable' })

        fireEvent.click(actions[0])
        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText('Status update failed')).not.toBeNull()
        expect(within(alert).getByText('toggle exploded')).not.toBeNull()
        // 其余行与页面主体保持渲染
        expect(screen.getByText('run.failed')).not.toBeNull()

        fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2))
        expect(mocks.update).toHaveBeenNthCalledWith(1, 'hook-1', { enabled: false })
        expect(mocks.update).toHaveBeenNthCalledWith(2, 'hook-1', { enabled: false })
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })

    it('scopes the inline error to the failing row only', async () => {
        mocks.update.mockRejectedValue(new Error('boom'))
        const { queryClient } = renderPage()
        const actions = await screen.findAllByRole('button', { name: 'Disable' })

        fireEvent.click(actions[1])
        await screen.findByRole('alert')
        const failedRow = screen.getByText('run.failed').closest('div[class*="border-b"]') as HTMLElement
        expect(within(failedRow).getByRole('alert')).not.toBeNull()
        const otherRow = screen.getByText('artifact.created').closest('div[class*="border-b"]') as HTMLElement
        expect(within(otherRow).queryByRole('alert')).toBeNull()
        queryClient.clear()
    })
})

describe('HooksPage virtualization threshold (P29 #7)', () => {
    beforeEach(() => {
        mocks.update.mockReset().mockResolvedValue({})
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('renders rows with a normal map without Virtuoso at exactly 100 filtered hooks', async () => {
        const hundred = Array.from({ length: 100 }, (_, index) =>
            makeHook({ id: `hook-${index}`, event_type: `event.${index}`, target_id: `skill-${index}` }),
        )
        mocks.list.mockReset().mockResolvedValue({ hooks: hundred })
        const { queryClient } = renderPage()

        await screen.findByText('event.99')
        expect(screen.queryByTestId('virtuoso')).toBeNull()
        expect(screen.getAllByRole('button', { name: 'Disable' })).toHaveLength(100)
        queryClient.clear()
    })

    it('renders rows through Virtuoso with identical content beyond 100 filtered hooks', async () => {
        const plenty = Array.from({ length: 101 }, (_, index) =>
            makeHook({ id: `hook-${index}`, event_type: `event.${index}`, target_id: `skill-${index}`, enabled: index % 2 === 0 }),
        )
        mocks.list.mockReset().mockResolvedValue({ hooks: plenty })
        const { queryClient } = renderPage()

        const virtuoso = await screen.findByTestId('virtuoso')
        expect(within(virtuoso).getByText('event.100')).not.toBeNull()
        // 行内容与普通分支一致：状态文字徽标 + 启停按钮
        expect(within(virtuoso).getAllByText('Enabled').length).toBeGreaterThan(0)
        expect(within(virtuoso).getAllByText('Disabled').length).toBeGreaterThan(0)
        expect(within(virtuoso).getAllByRole('button', { name: 'Disable' }).length).toBeGreaterThan(0)
        queryClient.clear()
    })

    it('keeps HookRow roots as direct siblings so last:border-0 only drops the final divider', async () => {
        mocks.list.mockReset().mockResolvedValue({ hooks })
        const { queryClient, container } = renderPage()

        await screen.findByText('run.failed')
        const list = container.querySelector('.rounded-xl.border') as HTMLElement
        expect(list).not.toBeNull()
        const rows = Array.from(list.children) as HTMLElement[]
        // 每行的直接子节点就是 HookRow 根（带 border-b 分隔线类），不存在中间包装层
        expect(rows).toHaveLength(hooks.length)
        for (const row of rows) {
            expect(row.className).toContain('border-b')
            expect(row.textContent).toMatch(/artifact\.created|run\.failed/)
        }
        queryClient.clear()
    })
})
