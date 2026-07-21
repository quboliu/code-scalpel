import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MemoryPage from '@/app/(dashboard)/tack/memory/page'
import type { AgentMemoryEntry } from '@/lib/api'
import enMessages from '../../../messages/en.json'

const mocks = vi.hoisted(() => ({
    listAllMemories: vi.fn(),
    promoteMemory: vi.fn(),
    deleteAnyMemory: vi.fn(),
    formatDate: vi.fn((value: string) => `FMT(${value})`),
}))

vi.mock('@/lib/api', () => ({ api: { agent: mocks } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/utils', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/utils')>()),
    formatDate: mocks.formatDate,
}))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => {
            const raw = key.split('.').reduce<unknown>((node, part) => {
                if (node && typeof node === 'object') return (node as Record<string, unknown>)[part]
                return undefined
            }, enMessages)
            if (typeof raw !== 'string') return key
            if (!vars) return raw
            return raw.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`))
        },
    }),
}))

function makeMemory(overrides: Partial<AgentMemoryEntry> = {}): AgentMemoryEntry {
    return {
        id: 'mem-1',
        title: 'Prefers pnpm',
        content: 'Use pnpm for all installs.',
        scope: 'project',
        kind: 'preference',
        source: 'auto',
        project_id: 'abcdef1234567890',
        created_at: '2026-07-01T10:00:00Z',
        use_count: 3,
        ...overrides,
    }
}

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <MemoryPage />
            </QueryClientProvider>,
        ),
    }
}

function rowOf(memory: AgentMemoryEntry) {
    return within(screen.getByTestId(`memory-row-${memory.id}`))
}

describe('MemoryPage', () => {
    beforeEach(() => {
        mocks.listAllMemories.mockReset().mockResolvedValue({ memories: [] })
        mocks.promoteMemory.mockReset().mockResolvedValue({ status: 'ok' })
        mocks.deleteAnyMemory.mockReset().mockResolvedValue({ status: 'ok' })
        mocks.formatDate.mockClear()
    })

    afterEach(() => cleanup())

    it('query 失败显示可重试 ErrorState 而非假空态', async () => {
        mocks.listAllMemories.mockRejectedValueOnce(new Error('memory exploded')).mockResolvedValueOnce({ memories: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load memories')).not.toBeNull()
        expect(screen.queryByText('No memories yet')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listAllMemories).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })

    it('始终展示单次请求 300 条上限提示，且不宣称截断', async () => {
        renderPage()
        expect(await screen.findByText('Showing up to 300 memories per request.')).not.toBeNull()
        expect(screen.queryByText(/truncat/i)).toBeNull()
    })

    it('SearchInput：searchbox 过滤列表，本地化清除按钮重置搜索', async () => {
        const alpha = makeMemory({ id: 'mem-a', title: 'Alpha note', project_id: undefined })
        const beta = makeMemory({ id: 'mem-b', title: 'Beta note', scope: 'user', project_id: undefined })
        mocks.listAllMemories.mockResolvedValue({ memories: [alpha, beta] })
        renderPage()
        await screen.findByTestId('memory-row-mem-a')

        const searchbox = screen.getByRole('searchbox', { name: 'Search memories' })
        fireEvent.change(searchbox, { target: { value: 'alpha' } })
        expect(screen.queryByTestId('memory-row-mem-a')).not.toBeNull()
        expect(screen.queryByTestId('memory-row-mem-b')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
        expect((searchbox as HTMLInputElement).value).toBe('')
        expect(screen.queryByTestId('memory-row-mem-b')).not.toBeNull()
    })

    it('facet 过滤生效，Clear filters 展示活动数量并重置', async () => {
        const project = makeMemory({ id: 'mem-p', title: 'Project memory', project_id: 'proj-abcdef123456' })
        const user = makeMemory({ id: 'mem-u', title: 'User memory', scope: 'user', project_id: undefined })
        mocks.listAllMemories.mockResolvedValue({ memories: [project, user] })
        renderPage()
        await screen.findByTestId('memory-row-mem-p')

        const scopeGroup = screen.getByRole('group', { name: 'Scope' })
        fireEvent.click(within(scopeGroup).getByRole('button', { name: /^Project/ }))
        expect(screen.queryByTestId('memory-row-mem-u')).toBeNull()

        const clearButton = screen.getByRole('button', { name: 'Clear filters (1)' })
        fireEvent.click(clearButton)
        expect(screen.queryByTestId('memory-row-mem-u')).not.toBeNull()
        expect(screen.queryByRole('button', { name: /Clear filters/ })).toBeNull()
    })

    it('记忆行日期走 formatDate(created_at, locale)，非法值回退 notAvailable', async () => {
        const valid = makeMemory({ id: 'mem-1', created_at: '2026-07-01T10:00:00Z' })
        const invalid = makeMemory({ id: 'mem-2', title: 'Broken date', created_at: 'not-a-date', project_id: undefined })
        mocks.listAllMemories.mockResolvedValue({ memories: [valid, invalid] })
        renderPage()
        await screen.findByTestId('memory-row-mem-1')

        expect(mocks.formatDate).toHaveBeenCalledWith('2026-07-01T10:00:00Z', 'en')
        expect(rowOf(valid).getByText(/FMT\(2026-07-01T10:00:00Z\)/)).not.toBeNull()
        expect(mocks.formatDate.mock.calls.some(([value]) => value === 'not-a-date')).toBe(false)
        expect(rowOf(invalid).getByText(/n\/a/)).not.toBeNull()
    })

    it('长内容默认折叠，展开/收起按钮带 aria-expanded 与唯一 aria-controls；短内容无按钮', async () => {
        const longContent = `line one\n${'x'.repeat(200)}`
        const longMemory = makeMemory({ id: 'mem-long', title: 'Long', content: longContent })
        const shortMemory = makeMemory({ id: 'mem-short', title: 'Short', content: 'tiny', project_id: undefined })
        mocks.listAllMemories.mockResolvedValue({ memories: [longMemory, shortMemory] })
        renderPage()
        await screen.findByTestId('memory-row-mem-long')

        const toggle = rowOf(longMemory).getByRole('button', { name: 'Show more' })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        const contentId = toggle.getAttribute('aria-controls')
        expect(contentId).toBe('memory-content-mem-long')
        expect(document.getElementById(contentId as string)).not.toBeNull()
        // 页面内 id 唯一
        expect(document.querySelectorAll(`[id="${contentId}"]`).length).toBe(1)

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(rowOf(longMemory).getByRole('button', { name: 'Show less' })).not.toBeNull()

        expect(rowOf(shortMemory).queryByRole('button', { name: /Show/ })).toBeNull()
    })

    it('project_id 存在时渲染项目详情链接，缺失时不渲染', async () => {
        const linked = makeMemory({ id: 'mem-linked' })
        const unlinked = makeMemory({ id: 'mem-plain', title: 'No project', scope: 'user', project_id: undefined })
        mocks.listAllMemories.mockResolvedValue({ memories: [linked, unlinked] })
        renderPage()
        await screen.findByTestId('memory-row-mem-linked')

        const link = rowOf(linked).getByRole('link', { name: 'View project abcdef12' })
        expect(link.getAttribute('href')).toBe('/codesets/abcdef1234567890')
        expect(link.textContent).toBe('proj abcdef12')
        expect(rowOf(unlinked).queryByRole('link')).toBeNull()
    })

    it('仅 1 条记忆时英文计数为 1 memory 而非 1 memories', async () => {
        mocks.listAllMemories.mockResolvedValue({ memories: [makeMemory()] })
        renderPage()
        await screen.findByTestId('memory-row-mem-1')

        expect(screen.getByText('1 memory')).not.toBeNull()
        expect(screen.queryByText('1 memories')).toBeNull()
    })

    it('删除走 ConfirmDialog：不调用 window.confirm，取消后焦点回退触发按钮', async () => {
        const confirmSpy = vi.spyOn(window, 'confirm')
        const memory = makeMemory()
        mocks.listAllMemories.mockResolvedValue({ memories: [memory] })
        renderPage()
        await screen.findByTestId('memory-row-mem-1')

        const deleteButton = rowOf(memory).getByRole('button', { name: 'Delete' })
        fireEvent.click(deleteButton)
        expect(confirmSpy).not.toHaveBeenCalled()

        const dialog = await screen.findByRole('dialog', { name: 'Delete memory?' })
        expect(within(dialog).getByText(/Prefers pnpm/)).not.toBeNull()

        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(mocks.deleteAnyMemory).not.toHaveBeenCalled()
        await waitFor(() => expect(document.activeElement).toBe(deleteButton))
        confirmSpy.mockRestore()
    })

    it('删除确认调用 deleteAnyMemory，pending 期间确认键禁用，成功后 toast', async () => {
        const memory = makeMemory({ id: 'mem-1', title: '' })
        let resolveDelete: (value: { status: string }) => void = () => {}
        mocks.deleteAnyMemory.mockImplementation(() => new Promise((resolve) => { resolveDelete = resolve }))
        mocks.listAllMemories.mockResolvedValue({ memories: [memory] })
        const { toast } = await import('sonner')
        renderPage()
        await screen.findByTestId('memory-row-mem-1')

        fireEvent.click(rowOf(memory).getByRole('button', { name: 'Delete' }))
        const dialog = await screen.findByRole('dialog', { name: 'Delete memory?' })
        // 空标题回退 untitled
        expect(within(dialog).getByText(/\(untitled\)/)).not.toBeNull()

        const confirmButton = within(dialog).getByRole('button', { name: 'Delete' })
        fireEvent.click(confirmButton)
        await waitFor(() => expect(mocks.deleteAnyMemory).toHaveBeenCalledWith('mem-1'))
        await waitFor(() => expect((confirmButton as HTMLButtonElement).disabled).toBe(true))

        resolveDelete({ status: 'ok' })
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(toast.success).toHaveBeenCalledWith('Memory deleted')
    })

    it('promote：pending 显示本地化 promoting 文案（不硬编码 ...），成功/失败 toast', async () => {
        const memory = makeMemory()
        let resolvePromote: (value: { status: string }) => void = () => {}
        mocks.promoteMemory.mockImplementationOnce(() => new Promise((resolve) => { resolvePromote = resolve }))
        mocks.listAllMemories.mockResolvedValue({ memories: [memory] })
        const { toast } = await import('sonner')
        renderPage()
        await screen.findByTestId('memory-row-mem-1')

        fireEvent.click(rowOf(memory).getByRole('button', { name: 'Promote' }))
        await waitFor(() => expect(mocks.promoteMemory).toHaveBeenCalledWith('mem-1'))
        const pendingButton = await rowOf(memory).findByRole('button', { name: 'Promoting…' })
        expect((pendingButton as HTMLButtonElement).disabled).toBe(true)
        expect(rowOf(memory).queryByRole('button', { name: '...' })).toBeNull()

        resolvePromote({ status: 'ok' })
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Promoted to confirmed'))

        mocks.promoteMemory.mockRejectedValueOnce(new Error('nope'))
        fireEvent.click(rowOf(memory).getByRole('button', { name: 'Promote' }))
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Promote failed'))
    })
})
