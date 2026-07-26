import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FusionParadigmCanvas } from '@/components/paradigms/FusionParadigmCanvas'
import type { FusionParadigmDraft, Paradigm } from '@/lib/api'

const { createFusionDraftMock, createMock, pushMock, toastError, toastSuccess } = vi.hoisted(() => ({
    createFusionDraftMock: vi.fn(),
    createMock: vi.fn(),
    pushMock: vi.fn(),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
}))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            paradigms: {
                ...actual.api.paradigms,
                createFusionDraft: createFusionDraftMock,
                create: createMock,
            },
        },
    }
})

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: pushMock, back: vi.fn(), replace: vi.fn() }),
}))

vi.mock('sonner', () => ({
    toast: { error: toastError, success: toastSuccess },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, params?: Record<string, unknown>) => (
            params && 'count' in params ? `${key}:${String(params.count)}` : key
        ),
    }),
}))

const source = (id: string): Paradigm => ({
    id, owner_id: '11111111-1111-4111-8111-111111111111', visibility: 'private',
    target_kind: 'document', origin: 'user', title: id, summary: '', body_markdown: '',
    engine: null, applicability: '', user_edited: false, forked_from: null,
    published_version_id: null, source_meta: {}, created_at: '2026-07-15T00:00:00Z', updated_at: '2026-07-15T00:00:00Z',
})

const draftA: FusionParadigmDraft = {
    title: 'Draft A', summary: 'sa', body_markdown: 'ba', applicability: 'aa',
    source_paradigm_ids: ['p-1', 'p-2'], inherited_asset_links: [],
}
const draftB: FusionParadigmDraft = {
    title: 'Draft B', summary: 'sb', body_markdown: 'bb', applicability: 'ab',
    source_paradigm_ids: ['p-1', 'p-2'], inherited_asset_links: [],
}

afterEach(() => {
    vi.clearAllMocks()
})

describe('empty selection guidance', () => {
    it('never calls createFusionDraft and renders a recoverable guidance state', () => {
        render(<FusionParadigmCanvas paradigms={[]} backHref="/paradigms" />)

        expect(createFusionDraftMock).not.toHaveBeenCalled()
        expect(screen.getByText('paradigms.fusion.selectAtLeastTwo')).toBeTruthy()

        fireEvent.click(screen.getByText('paradigms.fusion.backToSources'))
        expect(pushMock).toHaveBeenCalledWith('/paradigms')
    })

    it('uses the provided safe from path for the back CTA even with a single valid source', () => {
        render(<FusionParadigmCanvas paradigms={[source('p-1')]} backHref="/paradigms/diagram" />)

        expect(createFusionDraftMock).not.toHaveBeenCalled()
        fireEvent.click(screen.getByText('paradigms.fusion.backToSources'))
        expect(pushMock).toHaveBeenCalledWith('/paradigms/diagram')
    })

    it('shows the invalid-handoff copy when a selection_key failed to resolve', () => {
        render(<FusionParadigmCanvas paradigms={[]} backHref="/paradigms" handoffFailed />)

        expect(createFusionDraftMock).not.toHaveBeenCalled()
        expect(screen.getByText('paradigms.fusion.handoffInvalid')).toBeTruthy()
        expect(screen.queryByText('paradigms.fusion.selectAtLeastTwo')).toBeNull()
    })
})

describe('partial source failures', () => {
    it('lists rejected source ids with safe error text in a role="alert" block', async () => {
        createFusionDraftMock.mockResolvedValue(draftA)

        render(
            <FusionParadigmCanvas
                paradigms={[source('p-1'), source('p-2')]}
                backHref="/paradigms"
                sourceErrors={[{ id: 'p-gone', message: '404 not found' }]}
            />,
        )

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('paradigms.fusion.sourceErrorsTitle:1')
        expect(alert.textContent).toContain('p-gone')
        expect(alert.textContent).toContain('404 not found')
        // 成功项不受影响，起草照常进行。
        await waitFor(() => expect(createFusionDraftMock).toHaveBeenCalledTimes(1))
    })

    it('shows the generic fallback copy when the rejection carried no message', () => {
        render(
            <FusionParadigmCanvas
                paradigms={[source('p-1')]}
                backHref="/paradigms"
                sourceErrors={[{ id: 'p-weird', message: '' }]}
            />,
        )

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('p-weird')
        expect(alert.textContent).toContain('paradigms.fusion.sourceLoadFailed')
    })
})

describe('fusion draft request lifecycle', () => {
    it('passes an AbortSignal to api.paradigms.createFusionDraft', async () => {
        createFusionDraftMock.mockResolvedValue(draftA)

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms" />)

        await waitFor(() => expect(createFusionDraftMock).toHaveBeenCalledTimes(1))
        const options = createFusionDraftMock.mock.calls[0][1] as { signal?: AbortSignal }
        expect(options?.signal).toBeInstanceOf(AbortSignal)
    })

    it('keeps Save disabled while drafting', async () => {
        createFusionDraftMock.mockImplementation(() => new Promise<FusionParadigmDraft>(() => {}))

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms" />)

        await waitFor(() => expect(createFusionDraftMock).toHaveBeenCalledTimes(1))
        const saveButton = screen.getByText('paradigms.fusion.confirm').closest('button')
        expect(saveButton?.disabled).toBe(true)
    })

    it('cancel button aborts the in-flight request without a failure toast', async () => {
        let capturedSignal: AbortSignal | undefined
        createFusionDraftMock.mockImplementation((_data: unknown, options?: { signal?: AbortSignal }) => {
            capturedSignal = options?.signal
            return new Promise<FusionParadigmDraft>((_resolve, reject) => {
                options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
            })
        })

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms" />)

        await waitFor(() => expect(screen.getByText('paradigms.fusion.cancelDraft')).toBeTruthy())
        fireEvent.click(screen.getByText('paradigms.fusion.cancelDraft'))

        await waitFor(() => expect(screen.queryByText('paradigms.fusion.cancelDraft')).toBeNull())
        expect(capturedSignal?.aborted).toBe(true)
        expect(toastError).not.toHaveBeenCalled()
        // drafting 结束：Redraft 恢复可点。
        const redraft = screen.getByText('paradigms.fusion.redraft').closest('button')
        expect(redraft?.disabled).toBe(false)
    })

    it('a late response from a superseded request never overwrites the newer draft', async () => {
        const resolvers: Array<(draft: FusionParadigmDraft) => void> = []
        createFusionDraftMock.mockImplementation(() => new Promise<FusionParadigmDraft>((resolve) => {
            resolvers.push(resolve)
        }))

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms" />)

        // 第一轮起草在飞 → 取消 → 立刻 Redraft 第二轮。
        await waitFor(() => expect(createFusionDraftMock).toHaveBeenCalledTimes(1))
        fireEvent.click(screen.getByText('paradigms.fusion.cancelDraft'))
        await waitFor(() => expect(screen.queryByText('paradigms.fusion.cancelDraft')).toBeNull())
        fireEvent.click(screen.getByText('paradigms.fusion.redraft'))
        await waitFor(() => expect(createFusionDraftMock).toHaveBeenCalledTimes(2))

        // 第二轮先返回：采用 Draft B。
        await act(async () => {
            resolvers[1](draftB)
        })
        const titleInput = screen.getByLabelText('paradigms.fields.title') as HTMLInputElement
        expect(titleInput.value).toBe('Draft B')

        // 第一轮（已被取代）晚返回：不得覆盖 Draft B，也不得弹失败 toast。
        await act(async () => {
            resolvers[0](draftA)
        })
        expect((screen.getByLabelText('paradigms.fields.title') as HTMLInputElement).value).toBe('Draft B')
        expect(toastError).not.toHaveBeenCalled()
    })

    it('cancelling a redraft keeps the previously loaded draft intact', async () => {
        createFusionDraftMock
            .mockResolvedValueOnce(draftA)
            .mockImplementation(() => new Promise<FusionParadigmDraft>(() => {}))

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms" />)

        await waitFor(() => {
            expect((screen.getByLabelText('paradigms.fields.title') as HTMLInputElement).value).toBe('Draft A')
        })

        fireEvent.click(screen.getByText('paradigms.fusion.redraft'))
        await waitFor(() => expect(screen.getByText('paradigms.fusion.cancelDraft')).toBeTruthy())
        fireEvent.click(screen.getByText('paradigms.fusion.cancelDraft'))

        // 取消后已有 draft 不被清空。
        expect((screen.getByLabelText('paradigms.fields.title') as HTMLInputElement).value).toBe('Draft A')
        expect(toastError).not.toHaveBeenCalled()
    })

    it('aborts the in-flight request on unmount', async () => {
        let capturedSignal: AbortSignal | undefined
        createFusionDraftMock.mockImplementation((_data: unknown, options?: { signal?: AbortSignal }) => {
            capturedSignal = options?.signal
            return new Promise<FusionParadigmDraft>(() => {})
        })

        const { unmount } = render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms" />)

        await waitFor(() => expect(createFusionDraftMock).toHaveBeenCalledTimes(1))
        expect(capturedSignal?.aborted).toBe(false)
        unmount()
        expect(capturedSignal?.aborted).toBe(true)
    })

    it('header cancel navigates to the safe backHref instead of router.back()', async () => {
        createFusionDraftMock.mockResolvedValue(draftA)

        render(<FusionParadigmCanvas paradigms={[source('p-1'), source('p-2')]} backHref="/paradigms/codeset" />)

        fireEvent.click(screen.getByText('paradigms.actions.cancel'))
        expect(pushMock).toHaveBeenCalledWith('/paradigms/codeset')
    })
})
