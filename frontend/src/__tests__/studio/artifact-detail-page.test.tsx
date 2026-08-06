import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudioArtifactDetailPage from '@/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page'
import { FeedbackList } from '@/app/(dashboard)/codesets/[id]/_components'
import type { ArtifactFeedback } from '@/lib/api'

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    getContent: vi.fn(),
    getReport: vi.fn(),
    listFeedback: vi.fn(),
    getLineage: vi.fn(),
    createFeedback: vi.fn(),
    createRevision: vi.fn(),
    download: vi.fn(),
    downloadReport: vi.fn(),
    push: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    triggerBrowserDownload: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    ApiError: class ApiError extends Error {},
    api: { artifacts: mocks },
}))

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'project-1', artifactId: 'artifact-1' }),
    useRouter: () => ({ push: mocks.push }),
}))

vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }))

const translations: Record<string, string> = {
    'common.backToCodeset': 'Back to codeset',
    'common.cancel': 'Cancel',
    'common.notAvailable': 'N/A',
    'common.retry': 'Retry',
    'tack.memory.showMore': 'Expand',
    'tack.memory.showLess': 'Collapse',
    'studio.artifactDetailTitle': 'Artifact detail',
    'studio.artifactDetailSubtitle': 'Detail subtitle',
    'studio.artifactMissing': 'Artifact not found.',
    'studio.artifactCreatedAt': 'Created at',
    'studio.artifactRun': 'Generation run',
    'studio.artifactParent': 'Parent artifact',
    'studio.lineagePath': 'Lineage position',
    'studio.lineageTitle': 'Revision lineage',
    'studio.lineageDescription': 'Lineage description',
    'studio.lineageRootBadge': 'Root',
    'studio.lineageLatestBadge': 'Latest',
    'studio.lineageCurrentBadge': 'Current',
    'studio.lineageRootValue': 'Root artifact',
    'studio.workflowTitle': 'Workflow',
    'studio.workflowDescription': 'Workflow description',
    'studio.tabContent': 'Content',
    'studio.tabReport': 'Report',
    'studio.tabActivity': 'Activity',
    'studio.artifactContentTitle': 'Artifact content',
    'studio.artifactContentUnavailable': 'No inline content.',
    'studio.reportBodyTitle': 'Report body',
    'studio.reportUnavailable': 'No report.',
    'studio.recentFeedbackTitle': 'Recent feedback',
    'studio.noFeedback': 'No feedback yet.',
    'studio.downloadArtifactAction': 'Download artifact',
    'studio.downloadArtifactSuccess': 'Artifact download started.',
    'studio.downloadArtifactError': 'Artifact download failed.',
    'studio.downloadReportAction': 'Download report',
    'studio.openRun': 'Open run',
    'studio.feedbackType': 'Feedback type',
    'studio.feedbackRating': 'Rating',
    'studio.feedbackComment': 'Comment',
    'studio.feedbackCommentPlaceholder': 'What should change?',
    'studio.feedbackSubmit': 'Submit feedback',
    'studio.feedbackSuccess': 'Feedback submitted.',
    'studio.feedbackError': 'Feedback failed.',
    'studio.revisionCreateTitle': 'Create revision',
    'studio.revisionPlaceholder': 'Describe the next revision',
    'studio.revisionAction': 'Create revision run',
}

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => translations[key] ?? key,
    }),
}))

// 保留真实共享组件（FeedbackList/StudioTopNav 是本批行为载体），仅替换触发浏览器下载的副作用。
vi.mock('@/app/(dashboard)/codesets/[id]/_components', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/app/(dashboard)/codesets/[id]/_components')>()
    return { ...original, triggerBrowserDownload: mocks.triggerBrowserDownload }
})

vi.mock('@/components/ui/tabs', () => ({
    Tabs: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    TabsList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    TabsTrigger: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
    TabsContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const LONG_RUN_ID = 'run-8f3a2c1e-4b5d-4e6f-9a0b-1c2d3e4f5a6b'

const artifact = {
    id: 'artifact-1',
    generation_run_id: LONG_RUN_ID,
    project_id: 'project-1',
    artifact_type: 'document',
    engine: 'demo',
    title: 'Example artifact',
    summary: 'Summary',
    status: 'ready',
    rendered_meta: null,
    version_no: 2,
    created_by: 'user-1',
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T00:00:00Z',
    parent_artifact_id: null,
    run: { id: LONG_RUN_ID, status: 'success' },
}

const olderArtifact = { ...artifact, id: 'artifact-0', version_no: 1, title: 'Older artifact', run: undefined }

const existingFeedback: ArtifactFeedback = {
    id: 'fb-old',
    artifact_id: 'artifact-1',
    generation_run_id: LONG_RUN_ID,
    feedback_type: 'useful',
    rating: 5,
    comment: 'old comment',
    user_id: 'user-9',
    user_display_name: 'Reviewer',
    created_at: '2026-07-20T00:00:00Z',
}

function renderPage() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <StudioArtifactDetailPage />
            </QueryClientProvider>,
        ),
    }
}

describe('Studio artifact detail page (T7-B)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.get.mockResolvedValue(artifact)
        mocks.getContent.mockResolvedValue({ inline_content: 'body text' })
        mocks.getReport.mockResolvedValue({ workflow_steps: [], markdown: '# Report' })
        mocks.listFeedback.mockResolvedValue({ feedback: [existingFeedback], total: 1 })
        mocks.getLineage.mockResolvedValue({ artifacts: [olderArtifact, artifact] })
        mocks.createFeedback.mockResolvedValue({})
        mocks.createRevision.mockResolvedValue({})
        mocks.download.mockResolvedValue({ blob: new Blob(['x']), filename: 'artifact-1.txt' })
        mocks.downloadReport.mockResolvedValue({ blob: new Blob(['x']), filename: 'report.md' })
    })

    afterEach(() => cleanup())

    it('lineage 查询失败只影响血缘区：其余区域正常渲染，错误块可重试', async () => {
        mocks.getLineage.mockReset()
            .mockRejectedValueOnce(new Error('lineage boom'))
            .mockResolvedValueOnce({ artifacts: [olderArtifact, artifact] })
        const { queryClient } = renderPage()

        // 主 artifact 与内容区不受血缘失败影响
        expect(await screen.findByText('Summary')).toBeTruthy()
        expect(screen.getByRole('region', { name: 'Artifact content' }).textContent).toContain('body text')
        expect(screen.getByText('old comment')).toBeTruthy()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('lineage boom')

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.getLineage).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        expect(screen.getByText('Older artifact')).toBeTruthy()
        queryClient.clear()
    })

    it('feedback 查询失败只影响反馈列表区：内容与血缘仍可用', async () => {
        mocks.listFeedback.mockReset().mockRejectedValue(new Error('feedback boom'))
        const { queryClient } = renderPage()

        expect((await screen.findByRole('region', { name: 'Artifact content' })).textContent).toContain('body text')
        expect(await screen.findByText('Older artifact')).toBeTruthy()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('feedback boom')
        // 表单区不被遮蔽
        expect(screen.getByRole('button', { name: 'Submit feedback' })).toBeTruthy()
        queryClient.clear()
    })

    it('下载进入 pending 后按钮禁用且防重复触发，完成后恢复并提示成功', async () => {
        let resolveDownload: ((value: { blob: Blob; filename: string }) => void) | undefined
        mocks.download.mockReset().mockImplementation(
            () => new Promise((resolve) => { resolveDownload = resolve }),
        )
        const { queryClient } = renderPage()

        const button = (await screen.findByRole('button', { name: 'Download artifact' })) as HTMLButtonElement
        fireEvent.click(button)
        await waitFor(() => expect(button.disabled).toBe(true))
        expect((screen.getByRole('button', { name: 'Download report' }) as HTMLButtonElement).disabled).toBe(true)

        fireEvent.click(button)
        expect(mocks.download).toHaveBeenCalledTimes(1)

        await act(async () => resolveDownload?.({ blob: new Blob(['x']), filename: 'artifact-1.txt' }))
        await waitFor(() => expect((screen.getByRole('button', { name: 'Download artifact' }) as HTMLButtonElement).disabled).toBe(false))
        expect(mocks.toastSuccess).toHaveBeenCalledWith('Artifact download started.')
        expect(mocks.triggerBrowserDownload).toHaveBeenCalledWith(expect.any(Blob), 'artifact-1.txt')
        queryClient.clear()
    })

    it('内容与报告消费 CodeBlock：命名 region 地标、tabIndex=0、保留原文', async () => {
        const { queryClient } = renderPage()

        const contentRegion = await screen.findByRole('region', { name: 'Artifact content' })
        expect(contentRegion.tagName).toBe('PRE')
        expect(contentRegion.tabIndex).toBe(0)
        expect(contentRegion.textContent).toContain('body text')

        const reportRegion = screen.getByRole('region', { name: 'Report body' })
        expect(reportRegion.tagName).toBe('PRE')
        expect(reportRegion.textContent).toContain('# Report')
        queryClient.clear()
    })

    it('血缘当前项带 aria-current 与「当前」徽章，窄屏版本选择器可切换导航', async () => {
        const { queryClient } = renderPage()

        const currentLink = await screen.findByRole('link', { name: /Current/ })
        expect(currentLink.getAttribute('aria-current')).toBe('page')
        expect(currentLink.getAttribute('href')).toBe('/codesets/project-1/artifacts/artifact-1')

        const olderLink = screen.getByRole('link', { name: /Older artifact/ })
        expect(olderLink.getAttribute('aria-current')).toBeNull()

        const selector = screen.getByLabelText('Revision lineage')
        fireEvent.change(selector, { target: { value: 'artifact-0' } })
        expect(mocks.push).toHaveBeenCalledWith('/codesets/project-1/artifacts/artifact-0')
        queryClient.clear()
    })

    it('长 run id 默认按前后缀截断，可键盘按钮展开完整值并收回', async () => {
        const { queryClient } = renderPage()

        // 等待摘要卡渲染
        await screen.findByText('Summary')
        expect(screen.queryByText(LONG_RUN_ID)).toBeNull()
        expect(screen.getByText('run-8f3a2c1e…4f5a6b')).toBeTruthy()

        const toggle = screen.getByRole('button', { name: 'Expand' })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(screen.getByText(LONG_RUN_ID)).toBeTruthy()
        expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'Collapse' }))
        expect(screen.queryByText(LONG_RUN_ID)).toBeNull()
        queryClient.clear()
    })

    it('反馈提交成功后新条目在列表刷新后获得行级高亮，旧条目不亮', async () => {
        const created = {
            id: 'fb-new',
            feedback_type: 'needs_revision',
            rating: 4,
            comment: 'brand new comment',
            user_id: 'user-1',
            created_at: '2026-07-21T00:00:00Z',
        }
        mocks.createFeedback.mockReset().mockResolvedValue(created)
        mocks.listFeedback.mockReset()
            .mockResolvedValueOnce({ feedback: [existingFeedback], total: 1 })
            .mockResolvedValue({ feedback: [existingFeedback, created], total: 2 })
        const { queryClient } = renderPage()

        const submit = await screen.findByRole('button', { name: 'Submit feedback' })
        fireEvent.click(submit)
        await waitFor(() => expect(mocks.createFeedback).toHaveBeenCalledTimes(1))

        const newComment = await screen.findByText('brand new comment')
        const newCard = newComment.parentElement as HTMLElement
        expect(newCard.className).toContain('ring-1')
        expect(newCard.className).toContain('bg-blue-50/70')

        const oldCard = screen.getByText('old comment').parentElement as HTMLElement
        expect(oldCard.className).not.toContain('ring-1')
        queryClient.clear()
    })

    it('主 artifact 查询失败时呈现页面级错误并可重试', async () => {
        mocks.get.mockReset()
            .mockRejectedValueOnce(new Error('artifact boom'))
            .mockResolvedValueOnce(artifact)
        const { queryClient } = renderPage()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('artifact boom')
        expect(screen.queryByText('Summary')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2))
        expect(await screen.findByText('Summary')).toBeTruthy()
        queryClient.clear()
    })
})

describe('FeedbackList highlightId', () => {
    const items = [existingFeedback, { ...existingFeedback, id: 'fb-2', comment: 'second comment' }]

    it('highlightId 匹配真实条目时仅该条目高亮', () => {
        render(<FeedbackList locale="en" feedback={items} highlightId="fb-2" />)

        const matched = screen.getByText('second comment').parentElement as HTMLElement
        const other = screen.getByText('old comment').parentElement as HTMLElement
        expect(matched.className).toContain('ring-1')
        expect(other.className).not.toContain('ring-1')
    })

    it('highlightId 无匹配项时不施加任何高亮', () => {
        render(<FeedbackList locale="en" feedback={items} highlightId="fb-missing" />)

        for (const comment of ['old comment', 'second comment']) {
            expect((screen.getByText(comment).parentElement as HTMLElement).className).not.toContain('ring-1')
        }
    })

    it('不传 highlightId 时维持既有渲染', () => {
        render(<FeedbackList locale="en" feedback={items} />)

        for (const comment of ['old comment', 'second comment']) {
            const card = screen.getByText(comment).parentElement as HTMLElement
            expect(card.className).toContain('bg-white')
            expect(card.className).not.toContain('ring-1')
        }
    })
})
