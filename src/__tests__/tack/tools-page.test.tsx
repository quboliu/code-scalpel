import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ToolsPage from '@/app/(dashboard)/tack/tools/page'

const mocks = vi.hoisted(() => ({
    listTools: vi.fn(),
    getAgent: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: {
        agent: { listTools: mocks.listTools },
        observability: { getAgent: mocks.getAgent },
    },
}))

vi.mock('@/lib/i18n', () => {
    const MESSAGES: Record<string, string> = {
        'common.retry': 'Retry',
        'tack.tools.title': 'Tools',
        'tack.tools.pageDescription': 'Browse callable agent tools, parameter contracts, and runtime metrics.',
        'tack.tools.searchAriaLabel': 'Search tools',
        'tack.tools.searchPlaceholder': 'Search tools…',
        'tack.tools.clearSearch': 'Clear tool search',
        'tack.tools.clearFilters': 'Clear filters',
        'tack.tools.filterCategory': 'Category',
        'tack.tools.filterTraits': 'Traits',
        'tack.tools.readOnly': 'read-only',
        'tack.tools.concurrent': 'Concurrent',
        'tack.tools.badgesLegend': 'RO = read-only tool · ∥ = concurrency-safe tool',
        'tack.tools.detailsFor': 'Details for {name}',
        'tack.tools.telemetryUnknown': 'No telemetry',
        'tack.tools.telemetryUnavailable': 'Runtime telemetry is temporarily unavailable. The tool list below is unaffected.',
        'tack.tools.noCallsYet': '0 calls',
        'tack.tools.empty': 'No tools match.',
        'tack.tools.emptyAll': 'No tools registered',
        'tack.tools.emptyAllDescription': 'The agent has no registered or available tools yet.',
        'tack.tools.emptyFilteredDescription': 'Try another category, clear the read-only filter, or adjust the search term.',
        'tack.tools.thTool': 'Tool',
        'tack.tools.thCategory': 'Category',
        'tack.tools.thDescription': 'Description',
        'tack.tools.thDetails': 'Details',
        'tack.tools.thParam': 'Param',
        'tack.tools.thType': 'Type',
        'tack.tools.thReq': 'Req',
        'tack.tools.calls': 'Calls',
        'tack.tools.avgDuration': 'Avg',
        'tack.tools.errorRate': 'Errors',
        'tack.tools.params': 'Parameters',
        'tack.tools.args': '{n} args',
        'tack.tools.noParams': 'No parameters.',
        'tack.tools.required': 'required',
        'tack.tools.rawContract': 'Raw agent contract',
        'tack.tools.categoryUnknown': 'Uncategorized',
        'tack.tools.countAll': '{n} tools',
        'tack.tools.countFiltered': '{filtered} of {total} tools',
        'tack.tools.categories.graph': 'Graph',
        'tack.tools.categories.file': 'File',
        'tack.tools.loadErrorTitle': 'Failed to load tools',
        'tack.tools.loadErrorDescription': 'The tool list could not be retrieved.',
    }
    return {
        useI18n: () => ({
            locale: 'en',
            t: (key: string, vars?: Record<string, string | number>) =>
                (MESSAGES[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars?.[name] ?? `{${name}}`)),
        }),
    }
})

const enrichedGraphTool = {
    name: 'read_graph',
    description: 'RAW CONTRACT: read the graph',
    category: 'graph',
    parameters: [
        { name: 'project_id', type: 'string', required: true, description: 'project id' },
        { name: 'limit', type: 'number', required: false, description: 'max results' },
    ],
    is_read_only: true,
    is_concurrency_safe: true,
}

const enrichedFileTool = {
    name: 'write_file',
    description: 'RAW CONTRACT: write a file',
    category: 'file',
    parameters: [{ name: 'file', type: 'string', required: true, description: 'path' }],
    is_read_only: false,
    is_concurrency_safe: false,
}

// legacy ToolInfo：只有 name/description/args，没有 category/parameters/能力位
const legacyTool = {
    name: 'legacy_tool',
    description: 'Legacy contract text',
    args: [{ name: 'q', type: 'string', required: true, description: 'query text' }],
}

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <ToolsPage />
            </QueryClientProvider>,
        ),
    }
}

function allElementIds(): string[] {
    return Array.from(document.querySelectorAll('[id]')).map((el) => el.id)
}

beforeEach(() => {
    mocks.listTools.mockReset().mockResolvedValue({ tools: [] })
    mocks.getAgent.mockReset().mockResolvedValue({ tool_stats: [] })
})

afterEach(() => cleanup())

describe('ToolsPage query states', () => {
    it('shows a retryable error instead of a false empty state', async () => {
        mocks.listTools.mockRejectedValueOnce(new Error('tools exploded')).mockResolvedValueOnce({ tools: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load tools')).not.toBeNull()
        expect(screen.queryByText('No tools match.')).toBeNull()
        expect(screen.queryByText('No tools registered')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listTools).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })

    it('distinguishes API-empty list from filter-empty results', async () => {
        const { queryClient, unmount } = renderPage()
        // API 成功但列表为空
        expect(await screen.findByText('No tools registered')).not.toBeNull()
        expect(screen.getByText('The agent has no registered or available tools yet.')).not.toBeNull()
        expect(screen.queryByText('No tools match.')).toBeNull()
        queryClient.clear()
        unmount()

        // 有工具但搜索无匹配
        mocks.listTools.mockResolvedValue({ tools: [enrichedGraphTool] })
        renderPage()
        expect(await screen.findAllByText('read_graph')).not.toHaveLength(0)
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search tools' }), { target: { value: 'zzz-no-hit' } })
        expect(await screen.findByText('No tools match.')).not.toBeNull()
        expect(screen.getByText('Try another category, clear the read-only filter, or adjust the search term.')).not.toBeNull()
        expect(screen.queryByText('No tools registered')).toBeNull()
    })
})

describe('ToolsPage legacy ToolInfo fallback', () => {
    it('renders legacy args safely without claiming RO/concurrency metadata', async () => {
        mocks.listTools.mockResolvedValue({ tools: [legacyTool] })
        renderPage()

        expect(await screen.findAllByText('legacy_tool')).not.toHaveLength(0)
        // category 未知 → 明确的未分类口径，不崩溃、不渲染 undefined
        expect(screen.getAllByText('Uncategorized').length).toBeGreaterThan(0)
        expect(screen.queryByText(/undefined/)).toBeNull()
        // legacy 不得假称 RO / 并发徽章
        expect(screen.queryByText('RO')).toBeNull()
        // args 归一化为参数计数
        expect(screen.getAllByText('1 args').length).toBeGreaterThan(0)

        // 展开后 legacy args 以参数表呈现
        const toggle = screen.getAllByRole('button', { name: 'Details for legacy_tool' })[0]
        fireEvent.click(toggle)
        const region = (await screen.findAllByRole('region', { name: 'Details for legacy_tool' }))[0]
        expect(within(region).getByText('q')).not.toBeNull()
        expect(within(region).getByText('query text')).not.toBeNull()
    })
})

describe('ToolsPage responsive dual view', () => {
    it('renders mobile cards and a real desktop table with scoped headers and min width', async () => {
        mocks.listTools.mockResolvedValue({ tools: [enrichedGraphTool] })
        renderPage()
        await screen.findAllByText('read_graph')

        const cards = screen.getByTestId('tools-cards')
        expect(cards.tagName).toBe('UL')
        expect(cards.className).toContain('md:hidden')

        const table = screen.getByTestId('tools-table')
        expect(table.tagName).toBe('TABLE')
        expect(table.className).toContain('min-w-[720px]')
        expect(table.closest('div')?.className).toContain('overflow-x-auto')
        expect(table.querySelectorAll('thead th[scope="col"]')).toHaveLength(7)
    })

    it('generates collision-free disclosure ids for names that sanitize identically', async () => {
        // fs.read 与 fs-read 在破坏性 replace 下会撞 id；一一对应编码下必须区分
        const dotTool = { ...enrichedGraphTool, name: 'fs.read' }
        const dashTool = { ...enrichedGraphTool, name: 'fs-read' }
        mocks.listTools.mockResolvedValue({ tools: [dotTool, dashTool] })
        renderPage()
        await screen.findAllByText('fs.read')

        const dotToggles = screen.getAllByRole('button', { name: 'Details for fs.read' })
        const dashToggles = screen.getAllByRole('button', { name: 'Details for fs-read' })
        expect(dotToggles).toHaveLength(2)
        expect(dashToggles).toHaveLength(2)

        fireEvent.click(dotToggles[0])
        fireEvent.click(dashToggles[0])

        const controls = [...dotToggles, ...dashToggles].map((btn) => btn.getAttribute('aria-controls'))
        for (const id of controls) expect(id).toBeTruthy()
        expect(new Set(controls).size).toBe(4)
        // 每个 aria-controls 都指向真实存在、且属于该工具的 region
        for (const btn of [...dotToggles, ...dashToggles]) {
            const region = document.getElementById(btn.getAttribute('aria-controls') as string)
            expect(region?.getAttribute('role')).toBe('region')
        }
        // 全局无重复 id
        expect(new Set(allElementIds()).size).toBe(allElementIds().length)
    })

    it('keeps disclosure ids unique across variants with valid aria wiring and open state', async () => {
        mocks.listTools.mockResolvedValue({ tools: [enrichedGraphTool] })
        renderPage()
        await screen.findAllByText('read_graph')

        const toggles = screen.getAllByRole('button', { name: 'Details for read_graph' })
        expect(toggles).toHaveLength(2) // mobile 卡 + desktop 行各一
        for (const toggle of toggles) {
            expect(toggle.getAttribute('aria-expanded')).toBe('false')
            // 折叠时不留下指向不存在区域的无效引用
            expect(toggle.getAttribute('aria-controls')).toBeNull()
        }
        expect(new Set(allElementIds()).size).toBe(allElementIds().length)

        // mobile 展开
        fireEvent.click(toggles[0])
        const mobileToggle = screen.getAllByRole('button', { name: 'Details for read_graph' })[0]
        expect(mobileToggle.getAttribute('aria-expanded')).toBe('true')
        const mobileId = mobileToggle.getAttribute('aria-controls')
        expect(mobileId).toBeTruthy()
        expect(mobileId).toContain('mobile')
        const mobileRegion = document.getElementById(mobileId as string)
        expect(mobileRegion?.getAttribute('role')).toBe('region')
        expect(mobileToggle.closest('[data-state]')?.getAttribute('data-state')).toBe('open')

        // 共享 expanded 状态下 desktop 分支同步展开，且 region id 不同
        const desktopToggle = screen.getAllByRole('button', { name: 'Details for read_graph' })[1]
        const desktopId = desktopToggle.getAttribute('aria-controls')
        expect(desktopId).toBeTruthy()
        expect(desktopId).not.toBe(mobileId)
        expect(document.getElementById(desktopId as string)?.getAttribute('role')).toBe('region')
        expect(desktopToggle.closest('[data-state]')?.getAttribute('data-state')).toBe('open')

        // 两套 region 并存时 id 仍全局唯一
        expect(new Set(allElementIds()).size).toBe(allElementIds().length)

        // 折叠回退：引用随区域一起消失
        fireEvent.click(desktopToggle)
        expect(screen.getAllByRole('button', { name: 'Details for read_graph' })[0].getAttribute('aria-controls')).toBeNull()
        expect(screen.queryByRole('region', { name: 'Details for read_graph' })).toBeNull()
    })
})

describe('ToolsPage badges, legend and table a11y', () => {
    it('exposes full badge names to AT, renders a legend, and gives the required star text semantics', async () => {
        mocks.listTools.mockResolvedValue({ tools: [enrichedGraphTool] })
        renderPage()
        await screen.findAllByText('read_graph')

        // legend 解释两枚缩写徽章
        expect(screen.getByTestId('tools-badge-legend').textContent).toContain('RO = read-only tool')

        // RO / ∥ 缩写视觉保留但 aria-hidden，sr-only 提供全称
        const table = screen.getByTestId('tools-table')
        const srTexts = Array.from(table.querySelectorAll('.sr-only')).map((el) => el.textContent)
        expect(srTexts).toContain('read-only')
        expect(srTexts).toContain('Concurrent')
        const roBadge = within(table).getByText('RO')
        expect(roBadge.getAttribute('aria-hidden')).toBe('true')

        // 展开后：参数子表 th scope=col，必填星号带文字语义
        fireEvent.click(screen.getAllByRole('button', { name: 'Details for read_graph' })[1])
        const region = (await screen.findAllByRole('region', { name: 'Details for read_graph' }))[0]
        expect(region.querySelectorAll('th[scope="col"]').length).toBe(4)
        const star = within(region).getByText('*')
        expect(star.getAttribute('aria-hidden')).toBe('true')
        expect(within(region).getAllByText('required').length).toBeGreaterThan(0)
    })
})

describe('ToolsPage telemetry honesty', () => {
    const tools = [
        { ...enrichedGraphTool, name: 'tool_no_stats' },
        { ...enrichedGraphTool, name: 'tool_zero_calls' },
        { ...enrichedGraphTool, name: 'tool_active' },
    ]

    it('distinguishes missing stats, zero calls and non-zero stats', async () => {
        mocks.listTools.mockResolvedValue({ tools })
        mocks.getAgent.mockResolvedValue({
            tool_stats: [
                { tool_name: 'tool_zero_calls', call_count: 0, avg_duration_ms: 0, error_count: 0, error_rate: 0 },
                { tool_name: 'tool_active', call_count: 3, avg_duration_ms: 41.6, error_count: 1, error_rate: 0.34 },
            ],
        })
        renderPage()
        const table = await screen.findByTestId('tools-table')

        const noStatsRow = within(table).getByText('tool_no_stats').closest('tr') as HTMLElement
        expect(within(noStatsRow).getAllByText('No telemetry')).toHaveLength(3)

        const zeroRow = within(table).getByText('tool_zero_calls').closest('tr') as HTMLElement
        expect(within(zeroRow).getByText('0')).not.toBeNull()
        expect(within(zeroRow).getAllByText('0 calls')).toHaveLength(2)
        expect(within(zeroRow).queryByText('No telemetry')).toBeNull()

        const activeRow = within(table).getByText('tool_active').closest('tr') as HTMLElement
        expect(within(activeRow).getByText('3')).not.toBeNull()
        expect(within(activeRow).getByText('42ms')).not.toBeNull()
        expect(within(activeRow).getByText('34%')).not.toBeNull()
        expect(within(activeRow).queryByText('No telemetry')).toBeNull()
    })

    it('marks telemetry unavailable on observability failure without hiding the tool list', async () => {
        mocks.listTools.mockResolvedValue({ tools: [enrichedGraphTool] })
        mocks.getAgent.mockRejectedValue(new Error('obs down'))
        renderPage()

        expect((await screen.findByTestId('tools-telemetry-note')).textContent).toContain('temporarily unavailable')
        expect(screen.getAllByText('read_graph')).not.toHaveLength(0)
        expect(screen.queryByText('No tools registered')).toBeNull()
        const table = screen.getByTestId('tools-table')
        const row = within(table).getByText('read_graph').closest('tr') as HTMLElement
        expect(within(row).getAllByText('No telemetry')).toHaveLength(3)
    })
})

describe('ToolsPage search and facets', () => {
    beforeEach(() => {
        mocks.listTools.mockResolvedValue({ tools: [enrichedGraphTool, enrichedFileTool] })
    })

    it('searches case-insensitively via SearchInput and clears back to full results', async () => {
        renderPage()
        await screen.findAllByText('read_graph')

        const searchbox = screen.getByRole('searchbox', { name: 'Search tools' })
        fireEvent.change(searchbox, { target: { value: 'WRITE_FILE' } })
        await waitFor(() => expect(screen.queryByText('read_graph')).toBeNull())
        expect(screen.getAllByText('write_file')).not.toHaveLength(0)

        fireEvent.click(screen.getByRole('button', { name: 'Clear tool search' }))
        await waitFor(() => expect(screen.getAllByText('read_graph')).not.toHaveLength(0))
        expect(screen.getAllByText('write_file')).not.toHaveLength(0)
    })

    it('intersects category and read-only facets and clears all facets at once', async () => {
        renderPage()
        await screen.findAllByText('read_graph')

        // 分类 facet：File → 只剩 write_file
        fireEvent.click(screen.getByRole('button', { name: 'File1' }))
        await waitFor(() => expect(screen.queryByText('read_graph')).toBeNull())
        expect(screen.getAllByText('write_file')).not.toHaveLength(0)

        // read-only facet 交集：write_file 非只读 → 筛选空态
        fireEvent.click(screen.getByRole('button', { name: 'read-only' }))
        expect(await screen.findByText('No tools match.')).not.toBeNull()

        // clear 同时清除全部分类/只读/搜索 facet
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search tools' }), { target: { value: 'nothing-matches' } })
        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
        await waitFor(() => expect(screen.getAllByText('read_graph')).not.toHaveLength(0))
        expect(screen.getAllByText('write_file')).not.toHaveLength(0)
        expect((screen.getByRole('searchbox', { name: 'Search tools' }) as HTMLInputElement).value).toBe('')
    })
})
