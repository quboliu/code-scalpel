import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import DocumentDetailPage from '@/app/(dashboard)/doc-collections/[documentId]/page'
import type { DocumentItem } from '@/lib/api'

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    runExtraction: vi.fn(),
    runAutoTag: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push }),
    useParams: () => ({ documentId: 'doc-1' }),
    usePathname: () => '/doc-collections/doc-1',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key} ${JSON.stringify(vars)}` : key,
    }),
}))

vi.mock('@/lib/api', () => ({
    api: {
        documents: {
            get: mocks.get,
            update: mocks.update,
            runExtraction: mocks.runExtraction,
            runAutoTag: mocks.runAutoTag,
        },
    },
}))

vi.mock('sonner', () => ({
    toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: (selector: (state: { user: { id: string } }) => unknown) =>
        selector({ user: { id: 'user-1' } }),
}))

vi.mock('@/components/paradigms/ParadigmSoulStrip', () => ({
    ParadigmSoulStrip: () => null,
}))

// Monaco 编辑器（dynamic ssr:false）收敛为同步桩件：只暴露 onChange 通道。
vi.mock('next/dynamic', () => ({
    __esModule: true,
    default: () =>
        function EditorStub({ initialValue, onChange }: { initialValue?: string; onChange?: (markdown: string) => void }) {
            return (
                <textarea
                    aria-label="source-editor"
                    defaultValue={initialValue}
                    onChange={(event) => onChange?.(event.target.value)}
                />
            )
        },
}))

// 右轨重组件收敛为桩件：只暴露 runExtraction 触发通道。
vi.mock('@/app/(dashboard)/doc-collections/[documentId]/_components/document-rails', () => ({
    OwnerDocumentRail: ({ onRunExtraction }: { onRunExtraction: (type: 'structure') => Promise<void> }) => (
        <button
            type="button"
            onClick={() => {
                onRunExtraction('structure').catch(() => {})
            }}
        >
            run-extraction
        </button>
    ),
    ReadOnlyDocumentRail: () => null,
}))

vi.mock('@/components/doc-collection/MarkdownView', () => ({
    MarkdownView: () => <div data-testid="markdown-view" />,
}))
vi.mock('@/components/doc-collection/MarkdownOutline', () => ({
    MarkdownOutline: () => <nav data-testid="markdown-outline" />,
}))

const DOC = {
    id: 'doc-1',
    title: 'Spec',
    markdown: '# Hello\n\nBody',
    owner_id: 'user-1',
    word_count: 10,
    updated_at: '2026-07-26T10:00:00Z',
    visibility: 'private',
    tags: [],
    attachments: {},
    framework: '',
} as unknown as DocumentItem

function renderPage(): ReturnType<typeof render> {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const tree: ReactElement = (
        <QueryClientProvider client={client}>
            <DocumentDetailPage />
        </QueryClientProvider>
    )
    return render(tree)
}

async function renderLoadedPage() {
    mocks.get.mockResolvedValue(DOC)
    const utils = renderPage()
    await screen.findByDisplayValue('Spec')
    return utils
}

const OUTLINE_TITLE = 'docReader.outlineTitle'
const COLLAPSE_OUTLINE = `docReader.collapsePane {"title":"${OUTLINE_TITLE}"}`
const EXPAND_OUTLINE = `docReader.expandPane {"title":"${OUTLINE_TITLE}"}`

beforeEach(() => {
    vi.clearAllMocks()
    mocks.update.mockResolvedValue(DOC)
    mocks.runExtraction.mockResolvedValue({})
    mocks.runAutoTag.mockResolvedValue({ tags: [] })
})

afterEach(() => {
    cleanup()
})

describe('DocumentDetailPage (T9-A / P16)', () => {
    it('初始加载骨架：桌面三栏栅格 + 正文 max-w-[820px] 行骨架，无响应式断点', async () => {
        mocks.get.mockReturnValue(new Promise(() => {}))
        const { container } = renderPage()

        const main = container.querySelector('main')
        expect(main?.getAttribute('aria-busy')).toBe('true')

        const grid = container.querySelector('.grid')
        expect(grid?.className).toContain('grid-cols-[260px_minmax(0,1fr)_360px]')

        const article = container.querySelector('.max-w-\\[820px\\]')
        expect(article).not.toBeNull()

        // 桌面专项：loading 骨架不得含任何响应式断点前缀（sm:/md:/lg:/xl:/2xl:/max-*:）
        expect(main?.innerHTML).not.toMatch(/(?:^|["\s])(?:sm|md|lg|xl|2xl|max-\w+):/)
    })

    it('缺失文档：EmptyState + 返回文档库链接', async () => {
        mocks.get.mockRejectedValue(new Error('404'))
        renderPage()

        await screen.findByText('Document not found')
        const back = screen.getByRole('link', { name: /Back to articles/ })
        expect(back.getAttribute('href')).toBe('/doc-collections')
    })

    it('#1/#2 标题编辑：aria-label 可发现，Enter 显式提交且仅提交一次', async () => {
        await renderLoadedPage()

        const input = screen.getByLabelText('docReader.titleInputLabel')
        fireEvent.change(input, { target: { value: 'New title' } })
        fireEvent.keyDown(input, { key: 'Enter' })

        await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1))
        expect(mocks.update).toHaveBeenCalledWith('doc-1', { title: 'New title' })
        await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('docReader.titleSaved'))
    })

    it('#2 标题编辑：Esc 还原草稿，不触发写请求', async () => {
        await renderLoadedPage()

        const input = screen.getByLabelText('docReader.titleInputLabel') as HTMLInputElement
        fireEvent.change(input, { target: { value: 'Draft that will be dropped' } })
        fireEvent.keyDown(input, { key: 'Escape' })

        expect(mocks.update).not.toHaveBeenCalled()
        expect(input.value).toBe('Spec')
    })

    it('ViewModeSwitch：role=group + 双按钮 aria-pressed', async () => {
        await renderLoadedPage()

        const group = screen.getByRole('group', { name: 'docReader.viewModeGroup' })
        expect(group).toBeTruthy()
        expect(screen.getByRole('button', { name: 'docReader.readMode' }).getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByRole('button', { name: 'docReader.editMode' }).getAttribute('aria-pressed')).toBe('false')
    })

    it('#3 折叠轨：迁移 PaneRailChrome，toggle 带 aria-expanded/aria-controls', async () => {
        await renderLoadedPage()

        fireEvent.click(screen.getByRole('button', { name: COLLAPSE_OUTLINE }))

        const toggle = screen.getByRole('button', { name: EXPAND_OUTLINE })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(toggle.getAttribute('aria-controls')).toBe('doc-reader-left-panel')

        fireEvent.click(toggle)
        expect(screen.getByRole('button', { name: COLLAPSE_OUTLINE })).toBeTruthy()
    })

    it('#5 dirty 切换视图：ConfirmDialog 保护，确认后保存并切换（不吞内容）', async () => {
        await renderLoadedPage()

        fireEvent.click(screen.getByRole('button', { name: 'docReader.editMode' }))
        fireEvent.change(screen.getByLabelText('source-editor'), { target: { value: '# Edited' } })
        fireEvent.click(screen.getByRole('button', { name: 'docReader.readMode' }))

        // 弹确认框而不是直接切换
        await screen.findByText('docReader.unsavedTitle')
        expect(screen.getByLabelText('source-editor')).toBeTruthy()
        expect(mocks.update).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { name: 'docReader.saveAndContinue' }))
        await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('doc-1', { markdown: '# Edited' }))
        await waitFor(() => expect(screen.queryByText('docReader.unsavedTitle')).toBeNull())
        await waitFor(() => expect(screen.getByTestId('markdown-view')).toBeTruthy())
    })

    it('#5 dirty 切换视图：取消则留在编辑态，不写请求', async () => {
        await renderLoadedPage()

        fireEvent.click(screen.getByRole('button', { name: 'docReader.editMode' }))
        fireEvent.change(screen.getByLabelText('source-editor'), { target: { value: '# Edited' } })
        fireEvent.click(screen.getByRole('button', { name: 'docReader.readMode' }))

        await screen.findByText('docReader.unsavedTitle')
        fireEvent.click(screen.getByRole('button', { name: 'docReader.keepEditing' }))

        await waitFor(() => expect(screen.queryByText('docReader.unsavedTitle')).toBeNull())
        expect(mocks.update).not.toHaveBeenCalled()
        expect(screen.getByLabelText('source-editor')).toBeTruthy()
    })

    it('#6 保存失败：pill error 可点击并真实重试；成功后显示绝对时间', async () => {
        mocks.update.mockRejectedValueOnce(new Error('network'))
        await renderLoadedPage()

        const input = screen.getByLabelText('docReader.titleInputLabel')
        fireEvent.change(input, { target: { value: 'New title' } })
        fireEvent.keyDown(input, { key: 'Enter' })

        const retry = await screen.findByRole('button', { name: 'docReader.retrySave' })
        expect(mocks.toastError).toHaveBeenCalledWith('docReader.saveFailed')

        fireEvent.click(retry)
        await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2))
        expect(mocks.update).toHaveBeenLastCalledWith('doc-1', { title: 'New title' })

        const saved = await screen.findByText(/docReader\.savedAtTime/)
        expect(saved.textContent).toMatch(/\d{2}:\d{2}/)
    })

    it('#7 runExtraction：运行中反馈 → 失败行内重试 → 重试真实再调用', async () => {
        let rejectRun: (err: Error) => void = () => {}
        mocks.runExtraction.mockImplementationOnce(
            () =>
                new Promise((_resolve, reject) => {
                    rejectRun = reject
                }),
        )
        await renderLoadedPage()

        fireEvent.click(screen.getByRole('button', { name: 'run-extraction' }))
        await screen.findByText('docReader.extractionRunning')

        rejectRun(new Error('agent down'))
        await screen.findByText('docReader.extractionFailed')

        fireEvent.click(screen.getByRole('button', { name: 'docReader.retry' }))
        await waitFor(() => expect(mocks.runExtraction).toHaveBeenCalledTimes(2))
        expect(mocks.runExtraction).toHaveBeenLastCalledWith('doc-1', 'structure')

        // 第二次（mockResolvedValue）成功：错误横幅清除，pill 显示保存时间
        await waitFor(() => expect(screen.queryByText('docReader.extractionFailed')).toBeNull())
        await screen.findByText(/docReader\.savedAtTime/)
    })

    it('#7 runExtraction 成功：运行横幅消失，保存状态落地', async () => {
        await renderLoadedPage()

        fireEvent.click(screen.getByRole('button', { name: 'run-extraction' }))
        await waitFor(() => expect(mocks.runExtraction).toHaveBeenCalledWith('doc-1', 'structure'))
        await screen.findByText(/docReader\.savedAtTime/)
        expect(screen.queryByText('docReader.extractionRunning')).toBeNull()
    })
})
