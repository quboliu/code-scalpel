import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudioArtifactDetailPage from '@/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page'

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
}))

vi.mock('@/lib/api', () => ({
    ApiError: class ApiError extends Error {},
    api: { artifacts: mocks },
}))

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'project-1', artifactId: 'artifact-1' }),
    useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'common.cancel': 'Cancel',
            'studio.revisionAction': 'Create revision run',
            'studio.revisionConfirmTitle': 'Create a revision run?',
            'studio.revisionConfirmDescription': 'This creates a new generation run from the current artifact and carries your revision note.',
            'studio.revisionConfirmAction': 'Create revision run',
            'studio.revisionPlaceholder': 'Describe the next revision',
        })[key as 'common.cancel'] ?? key,
    }),
}))

vi.mock('@/app/(dashboard)/codesets/[id]/_components', () => ({
    EvidenceCoveragePanel: () => null,
    FeedbackList: () => null,
    StudioTopNav: () => null,
    WorkflowStepTimeline: () => null,
    getTranslatedRunStatus: () => '',
    summarizeWorkflowSteps: () => ({}),
    triggerBrowserDownload: vi.fn(),
}))

vi.mock('@/components/ui/tabs', () => ({
    Tabs: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    TabsList: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    TabsTrigger: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
    TabsContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const artifact = {
    id: 'artifact-1',
    generation_run_id: 'run-1',
    project_id: 'project-1',
    artifact_type: 'document',
    engine: 'demo',
    title: 'Example artifact',
    summary: 'Summary',
    status: 'ready',
    rendered_meta: null,
    version_no: 1,
    created_by: 'user-1',
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T00:00:00Z',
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

describe('Artifact revision confirmation', () => {
    beforeEach(() => {
        mocks.get.mockReset().mockResolvedValue(artifact)
        mocks.getContent.mockReset().mockResolvedValue({ inline_content: 'body' })
        mocks.getReport.mockReset().mockResolvedValue({ workflow_steps: [], markdown: '' })
        mocks.listFeedback.mockReset().mockResolvedValue({ feedback: [] })
        mocks.getLineage.mockReset().mockResolvedValue({ artifacts: [artifact] })
        mocks.createFeedback.mockReset().mockResolvedValue({})
        mocks.createRevision.mockReset().mockResolvedValue({})
        mocks.download.mockReset()
        mocks.downloadReport.mockReset()
    })

    afterEach(() => cleanup())

    it('only creates a revision after confirmation and blocks duplicate pending submissions', async () => {
        let resolveRevision: (() => void) | undefined
        mocks.createRevision.mockImplementation(() => new Promise<void>((resolve) => {
            resolveRevision = resolve
        }))
        const { queryClient } = renderPage()
        const trigger = await screen.findByRole('button', { name: 'Create revision run' })

        fireEvent.click(trigger)
        expect(mocks.createRevision).toHaveBeenCalledTimes(0)
        let dialog = await screen.findByRole('dialog', { name: 'Create a revision run?' })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
        expect(mocks.createRevision).toHaveBeenCalledTimes(0)
        expect(screen.queryByRole('dialog')).toBeNull()

        fireEvent.change(screen.getByPlaceholderText('Describe the next revision'), { target: { value: '  tighten evidence  ' } })
        fireEvent.click(trigger)
        dialog = await screen.findByRole('dialog', { name: 'Create a revision run?' })
        const confirm = within(dialog).getByRole('button', { name: 'Create revision run' }) as HTMLButtonElement
        fireEvent.click(confirm)

        await waitFor(() => expect(mocks.createRevision).toHaveBeenCalledWith('artifact-1', { comment: 'tighten evidence' }))
        await waitFor(() => expect(confirm.disabled).toBe(true))
        fireEvent.click(confirm)
        expect(mocks.createRevision).toHaveBeenCalledTimes(1)

        await act(async () => resolveRevision?.())
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        queryClient.clear()
    })
})
