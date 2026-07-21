import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

const translations: Record<string, string> = {
    'common.backToCodeset': 'Back to codeset',
    'common.cancel': 'Cancel',
    'common.retry': 'Retry',
    'common.notAvailable': 'N/A',
    'studio.runDetailTitle': 'Run detail',
    'studio.runDetailSubtitle': 'Run detail subtitle',
    'studio.runMissing': 'Generation run not found.',
    'studio.runRefreshing': 'Refreshing…',
    'studio.retryAction': 'Retry run',
    'studio.cancelAction': 'Cancel run',
    'studio.runRetryDisabledReason': 'Unavailable while the run is {status}; retry opens once the run reaches a terminal state.',
    'studio.runCancelDisabledReason': 'Unavailable while the run is {status}; only pending or running runs can be cancelled.',
    'studio.runRetryNextStep': 'Retry this run',
    'studio.runNextStepTitle': 'Next Steps',
    'studio.openLatestArtifact': 'Open Latest Artifact',
    'studio.runArtifactsTitle': 'Artifacts From This Run',
    'studio.runArtifactsDescription': 'Artifacts description',
    'studio.runArtifactsEmpty': 'This run has not persisted any artifacts yet.',
    'studio.runArtifactsLoadError': 'The full project artifact list could not be loaded.',
    'studio.runArtifactsScanSummary': 'Scanned all {scanned} artifacts in this project; {matched} are linked to this run.',
    'studio.workflowTitle': 'Workflow Snapshot',
    'studio.workflowDescription': 'Workflow description',
    'studio.workflowEmpty': 'No structured workflow steps were persisted for this run.',
    'studio.workflowDuration': '{duration} ms',
    'studio.workflowStartedAt': 'Started {date}',
    'studio.workflowCompletedAt': 'Completed {date}',
    'studio.workflowStatus.success': 'Success',
    'studio.workflowStatus.running': 'Running',
    'studio.runRequestTitle': 'Request Payload',
    'studio.runRequestDescription': 'Request description',
    'studio.runMetaTitle': 'Run Metadata',
    'studio.runSourceJob': 'Source Job',
    'studio.runSourceFingerprint': 'Source Fingerprint',
    'studio.runUpdatedAt': 'Updated',
    'studio.runCopyFingerprint': 'Copy source fingerprint',
    'studio.runCopySuccess': 'Copied',
    'studio.runCopyError': 'Copy failed',
    'studio.status.pending': 'Pending',
    'studio.status.planning': 'Planning',
    'studio.status.running': 'Running',
    'studio.status.validating': 'Validating',
    'studio.status.success': 'Success',
    'studio.status.failed': 'Failed',
    'studio.status.cancelled': 'Cancelled',
}

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            (translations[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars?.[name] ?? `{${name}}`)),
    }),
}))

vi.mock('@/components/paradigms/ResolvedReferencesIndicator', () => ({
    ResolvedReferencesIndicator: () => null,
}))

type RunStatus = 'pending' | 'planning' | 'running' | 'validating' | 'success' | 'failed' | 'cancelled'

function makeRun(status: RunStatus) {
    return {
        id: 'run-1',
        project_id: 'project-1',
        requested_by: 'user-1',
        mode: 'document',
        target_kind: 'prd',
        status,
        diagram_set_id: 'set-1',
        diagram_set_version_id: 'version-1',
        source_job_id: 'job-9f8e7d6c-very-long-source-job-identifier',
        source_fingerprint: 'fp-0123456789abcdef',
        output_language: 'en',
        request_config: { target_kind: 'prd', max_tokens: 4096 },
        context_plan: {
            workflow_steps: [
                { key: 'plan', label: 'Plan generation', status: 'success', duration_ms: 12 },
            ],
        },
        created_at: '2026-07-20T00:00:00Z',
        updated_at: '2026-07-20T00:00:00Z',
    }
}

function makeArtifact(id: string, runId: string) {
    return {
        id,
        generation_run_id: runId,
        project_id: 'project-1',
        artifact_type: 'document',
        engine: 'demo',
        title: `Artifact ${id}`,
        summary: `Summary ${id}`,
        status: 'published',
        rendered_meta: null,
        version_no: 1,
        created_by: 'user-1',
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

function mockPagedArtifacts(pages: Record<number, ReturnType<typeof makeArtifact>[]>, total: number) {
    mocks.listArtifacts.mockImplementation((_projectId: string, params: { page: number; page_size: number }) => {
        const artifacts = pages[params.page]
        if (!artifacts) {
            return Promise.reject(new Error(`unexpected page ${params.page}`))
        }
        return Promise.resolve({ artifacts, total, page: params.page, page_size: params.page_size })
    })
}

describe('Run detail page', () => {
    beforeEach(() => {
        mocks.getRun.mockReset().mockResolvedValue(makeRun('success'))
        mocks.cancel.mockReset().mockResolvedValue({})
        mocks.retry.mockReset().mockResolvedValue({})
        mocks.listArtifacts.mockReset().mockResolvedValue({ artifacts: [], total: 0, page: 1, page_size: 20 })
    })

    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
    })

    it('total > page_size 时拉全后续页，首页无匹配也能显示后页的关联产物', async () => {
        const page1 = Array.from({ length: 20 }, (_, i) => makeArtifact(`a-${i}`, 'other-run'))
        const page2 = Array.from({ length: 20 }, (_, i) => makeArtifact(`a-${20 + i}`, i >= 18 ? 'run-1' : 'other-run'))
        const page3 = Array.from({ length: 5 }, (_, i) => makeArtifact(`a-${40 + i}`, 'other-run'))
        mockPagedArtifacts({ 1: page1, 2: page2, 3: page3 }, 45)

        const { queryClient } = renderPage()

        expect(await screen.findByText('Artifact a-38')).toBeTruthy()
        expect(screen.getByText('Artifact a-39')).toBeTruthy()
        // 首页的非关联产物不得出现在列表里
        expect(screen.queryByText('Artifact a-0')).toBeNull()
        // 完整性口径：全量扫描数 / 关联数
        expect(screen.getByText('Scanned all 45 artifacts in this project; 2 are linked to this run.')).toBeTruthy()

        const requestedPages = mocks.listArtifacts.mock.calls.map((call) => [call[1].page, call[1].page_size])
        expect(requestedPages).toEqual([[1, 20], [2, 20], [3, 20]])
        queryClient.clear()
    })

    it('任一分页失败时落为错误区且可重试，不伪装空态', async () => {
        mocks.listArtifacts.mockImplementation((_projectId: string, params: { page: number; page_size: number }) => {
            if (params.page === 1) {
                return Promise.resolve({ artifacts: [makeArtifact('a-0', 'run-1')], total: 30, page: 1, page_size: 20 })
            }
            return Promise.reject(new Error('page 2 boom'))
        })

        const { queryClient } = renderPage()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('The full project artifact list could not be loaded.')
        expect(screen.queryByText('This run has not persisted any artifacts yet.')).toBeNull()
        expect(screen.queryByText(/Scanned all/)).toBeNull()

        mocks.listArtifacts.mockImplementation((_projectId: string, params: { page: number; page_size: number }) => {
            const all = [makeArtifact('a-0', 'run-1'), ...Array.from({ length: 29 }, (_, i) => makeArtifact(`b-${i}`, 'other-run'))]
            const start = (params.page - 1) * params.page_size
            return Promise.resolve({ artifacts: all.slice(start, start + params.page_size), total: 30, page: params.page, page_size: params.page_size })
        })
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

        expect(await screen.findByText('Artifact a-0')).toBeTruthy()
        expect(screen.getByText('Scanned all 30 artifacts in this project; 1 are linked to this run.')).toBeTruthy()
        queryClient.clear()
    })

    it('active run 显示刷新微指示与 aria-live，terminal run 不显示', async () => {
        mocks.getRun.mockResolvedValue(makeRun('running'))
        const { queryClient, unmount } = renderPage()

        const refreshing = await screen.findByText('Refreshing…')
        expect(refreshing.closest('p')!.getAttribute('aria-live')).toBe('polite')
        unmount()
        queryClient.clear()

        mocks.getRun.mockResolvedValue(makeRun('success'))
        const { queryClient: queryClient2 } = renderPage()
        await screen.findByText('Request Payload')
        expect(screen.queryByText('Refreshing…')).toBeNull()
        queryClient2.clear()
    })

    it('工作流步骤区域带 aria-live="polite"', async () => {
        const { queryClient } = renderPage()
        const stepLabel = await screen.findByText('Plan generation')
        const liveRegion = stepLabel.closest('[aria-live="polite"]')
        expect(liveRegion).not.toBeNull()
        queryClient.clear()
    })

    it('request_config 走 CodeBlock region 并经 prism 高亮 JSON token', async () => {
        const { queryClient } = renderPage()

        const region = await screen.findByRole('region', { name: 'Request Payload' })
        expect(region.tagName).toBe('PRE')
        expect(region.tabIndex).toBe(0)
        const code = region.querySelector('code')!
        expect(code.className).toContain('language-json')
        expect(code.textContent).toBe(JSON.stringify({ target_kind: 'prd', max_tokens: 4096 }, null, 2))
        // prism-react-renderer 产出 token 级 span，而非纯文本
        expect(code.querySelector('span.token')).not.toBeNull()
        queryClient.clear()
    })

    it('关联产物卡在工作流时间线之前，meta 区为语义 dl/dt/dd', async () => {
        mocks.listArtifacts.mockResolvedValue({ artifacts: [makeArtifact('a-0', 'run-1')], total: 1, page: 1, page_size: 20 })
        const { queryClient, container } = renderPage()

        const artifactsHeading = await screen.findByText('Artifacts From This Run')
        const workflowHeading = screen.getByText('Workflow Snapshot')
        expect(artifactsHeading.compareDocumentPosition(workflowHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

        const dl = container.querySelector('dl')
        expect(dl).not.toBeNull()
        expect(dl!.querySelectorAll('dt').length).toBe(3)
        expect(dl!.querySelectorAll('dd').length).toBe(3)
        const jobValue = screen.getByText('job-9f8e7d6c-very-long-source-job-identifier')
        expect(jobValue.className).toContain('font-mono')
        expect(jobValue.className).toContain('truncate')
        expect(jobValue.getAttribute('title')).toBe('job-9f8e7d6c-very-long-source-job-identifier')
        queryClient.clear()
    })

    it('fingerprint 复制成功路径：调用 clipboard 并显示成功反馈', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
        const { queryClient } = renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'Copy source fingerprint' }))
        await waitFor(() => expect(writeText).toHaveBeenCalledWith('fp-0123456789abcdef'))
        expect(await screen.findByText('Copied')).toBeTruthy()
        queryClient.clear()
    })

    it('fingerprint 复制失败路径：clipboard 拒绝时显示失败反馈，不假成功', async () => {
        const writeText = vi.fn().mockRejectedValue(new Error('denied'))
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
        const { queryClient } = renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'Copy source fingerprint' }))
        expect(await screen.findByText('Copy failed')).toBeTruthy()
        expect(screen.queryByText('Copied')).toBeNull()
        queryClient.clear()
    })

    it('clipboard 不可用时走 execCommand fallback，fallback 失败同样显示失败反馈', async () => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
        const execCommand = vi.fn().mockReturnValue(false)
        Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true })
        const { queryClient, unmount } = renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'Copy source fingerprint' }))
        expect(await screen.findByText('Copy failed')).toBeTruthy()
        expect(execCommand).toHaveBeenCalledWith('copy')
        // 临时 textarea 不得遗留
        expect(document.querySelectorAll('textarea').length).toBe(0)
        unmount()
        queryClient.clear()

        execCommand.mockReturnValue(true)
        const { queryClient: queryClient2 } = renderPage()
        fireEvent.click(await screen.findByRole('button', { name: 'Copy source fingerprint' }))
        expect(await screen.findByText('Copied')).toBeTruthy()
        expect(document.querySelectorAll('textarea').length).toBe(0)
        queryClient2.clear()
    })

    it('execCommand 直接抛异常时显示失败反馈且不遗留临时 textarea', async () => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
        const execCommand = vi.fn().mockImplementation(() => {
            throw new Error('execCommand unavailable')
        })
        Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true })
        const { queryClient } = renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'Copy source fingerprint' }))
        expect(await screen.findByText('Copy failed')).toBeTruthy()
        expect(screen.queryByText('Copied')).toBeNull()
        // 异常路径下 finally 仍须清理临时节点
        expect(document.querySelectorAll('textarea').length).toBe(0)
        queryClient.clear()
    })

    it('active run：retry 禁用且邻近显示状态理由并以 aria-describedby 关联', async () => {
        mocks.getRun.mockResolvedValue(makeRun('running'))
        const { queryClient } = renderPage()

        const retryButton = (await screen.findByRole('button', { name: 'Retry run' })) as HTMLButtonElement
        expect(retryButton.disabled).toBe(true)
        const reasonId = retryButton.getAttribute('aria-describedby')
        expect(reasonId).toBe('run-retry-disabled-reason')
        const reason = document.getElementById(reasonId!)
        expect(reason).not.toBeNull()
        expect(reason!.textContent).toContain('Running')

        // cancel 对 running 可用：不保留无关说明
        const cancelButton = screen.getByRole('button', { name: 'Cancel run' }) as HTMLButtonElement
        expect(cancelButton.disabled).toBe(false)
        expect(cancelButton.getAttribute('aria-describedby')).toBeNull()
        expect(document.getElementById('run-cancel-disabled-reason')).toBeNull()
        queryClient.clear()
    })

    it('terminal run：cancel 禁用显示理由，retry 可用无说明', async () => {
        mocks.getRun.mockResolvedValue(makeRun('success'))
        const { queryClient } = renderPage()

        const cancelButton = (await screen.findByRole('button', { name: 'Cancel run' })) as HTMLButtonElement
        expect(cancelButton.disabled).toBe(true)
        const reasonId = cancelButton.getAttribute('aria-describedby')
        expect(reasonId).toBe('run-cancel-disabled-reason')
        expect(document.getElementById(reasonId!)!.textContent).toContain('Success')

        const retryButton = screen.getByRole('button', { name: 'Retry run' }) as HTMLButtonElement
        expect(retryButton.disabled).toBe(false)
        expect(retryButton.getAttribute('aria-describedby')).toBeNull()
        queryClient.clear()
    })

    it('success 终态：提供最新产物入口与返回 codeset 链接', async () => {
        mocks.listArtifacts.mockResolvedValue({ artifacts: [makeArtifact('a-0', 'run-1')], total: 1, page: 1, page_size: 20 })
        const { queryClient } = renderPage()

        const openLatest = await screen.findByRole('link', { name: /Open Latest Artifact/ })
        expect(openLatest.getAttribute('href')).toBe('/codesets/project-1/artifacts/a-0')
        const backLinks = screen.getAllByRole('link', { name: 'Back to codeset' })
        expect(backLinks.length).toBeGreaterThan(0)
        expect(backLinks[0].getAttribute('href')).toBe('/codesets/project-1')
        expect(screen.queryByRole('button', { name: 'Retry this run' })).toBeNull()
        queryClient.clear()
    })

    it('failed 终态：下一步区提供明确 retry（直接执行）与返回 codeset 入口', async () => {
        mocks.getRun.mockResolvedValue(makeRun('failed'))
        const { queryClient } = renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'Retry this run' }))
        await waitFor(() => expect(mocks.retry).toHaveBeenCalledWith('run-1'))
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(screen.getAllByRole('link', { name: 'Back to codeset' })[0].getAttribute('href')).toBe('/codesets/project-1')
        expect(screen.queryByRole('link', { name: /Open Latest Artifact/ })).toBeNull()
        queryClient.clear()
    })

    it('cancelled 终态：下一步区同样提供 retry 与返回 codeset 入口', async () => {
        mocks.getRun.mockResolvedValue(makeRun('cancelled'))
        const { queryClient } = renderPage()

        expect(await screen.findByRole('button', { name: 'Retry this run' })).toBeTruthy()
        expect(screen.getAllByRole('link', { name: 'Back to codeset' })[0].getAttribute('href')).toBe('/codesets/project-1')
        queryClient.clear()
    })
})
