import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudioRunDetailPage from '@/app/(dashboard)/codesets/[id]/runs/[runId]/page'

const mocks = vi.hoisted(() => ({
    getRun: vi.fn(),
    cancel: vi.fn(),
    retry: vi.fn(),
    listArtifacts: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: {
        generation: { get: mocks.getRun, cancel: mocks.cancel, retry: mocks.retry },
        artifacts: { list: mocks.listArtifacts },
    },
}))

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'project-1', runId: 'run-1' }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'common.cancel': 'Cancel',
            'studio.cancelAction': 'Cancel run',
            'studio.retryAction': 'Retry run',
            'studio.cancelConfirmTitle': 'Cancel this run?',
            'studio.cancelConfirmDescription': 'This stops the current run. It will not continue automatically.',
            'studio.cancelConfirmAction': 'Cancel run',
        })[key as 'common.cancel'] ?? key,
    }),
}))

vi.mock('@/components/paradigms/ResolvedReferencesIndicator', () => ({
    ResolvedReferencesIndicator: () => null,
}))

vi.mock('@/app/(dashboard)/codesets/[id]/_components', () => ({
    ArtifactListCard: () => null,
    RunSummaryBanner: () => null,
    StudioTopNav: () => null,
    WorkflowStepTimeline: () => null,
    canCancelRun: (status: string) => status === 'pending' || status === 'running',
    canRetryRun: (status: string) => status === 'success' || status === 'failed' || status === 'cancelled',
    getTranslatedRunStatus: (_t: (key: string) => string, status: string) => status,
    parseWorkflowSteps: () => [],
    summarizeWorkflowSteps: () => ({}),
}))

function makeRun(status: 'running' | 'failed') {
    return {
        id: 'run-1',
        project_id: 'project-1',
        requested_by: 'user-1',
        mode: 'document',
        target_kind: 'prd',
        status,
        diagram_set_id: 'set-1',
        diagram_set_version_id: 'version-1',
        source_fingerprint: 'fingerprint',
        output_language: 'en',
        request_config: {},
        context_plan: {},
        created_at: '2026-07-20T00:00:00Z',
        updated_at: '2026-07-20T00:00:00Z',
    }
}

function renderPage() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <StudioRunDetailPage />
            </QueryClientProvider>,
        ),
    }
}

describe('Run cancellation confirmation', () => {
    beforeEach(() => {
        mocks.getRun.mockReset().mockResolvedValue(makeRun('running'))
        mocks.cancel.mockReset().mockResolvedValue({})
        mocks.retry.mockReset().mockResolvedValue({})
        mocks.listArtifacts.mockReset().mockResolvedValue({ artifacts: [] })
    })

    afterEach(() => cleanup())

    it('only cancels after confirmation and blocks duplicate pending submissions', async () => {
        let resolveCancel: (() => void) | undefined
        mocks.cancel.mockImplementation(() => new Promise<void>((resolve) => {
            resolveCancel = resolve
        }))
        const { queryClient } = renderPage()
        const trigger = await screen.findByRole('button', { name: 'Cancel run' })

        fireEvent.click(trigger)
        expect(mocks.cancel).toHaveBeenCalledTimes(0)
        let dialog = await screen.findByRole('dialog', { name: 'Cancel this run?' })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
        expect(mocks.cancel).toHaveBeenCalledTimes(0)
        expect(screen.queryByRole('dialog')).toBeNull()

        fireEvent.click(trigger)
        dialog = await screen.findByRole('dialog', { name: 'Cancel this run?' })
        const confirm = within(dialog).getByRole('button', { name: 'Cancel run' }) as HTMLButtonElement
        fireEvent.click(confirm)
        await waitFor(() => expect(mocks.cancel).toHaveBeenCalledWith('run-1'))
        await waitFor(() => expect(confirm.disabled).toBe(true))
        fireEvent.click(confirm)
        expect(mocks.cancel).toHaveBeenCalledTimes(1)

        await act(async () => resolveCancel?.())
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        queryClient.clear()
    })

    it('retries directly without opening a confirmation dialog', async () => {
        mocks.getRun.mockResolvedValue(makeRun('failed'))
        const { queryClient } = renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'Retry run' }))
        await waitFor(() => expect(mocks.retry).toHaveBeenCalledWith('run-1'))
        expect(screen.queryByRole('dialog')).toBeNull()
        queryClient.clear()
    })
})
