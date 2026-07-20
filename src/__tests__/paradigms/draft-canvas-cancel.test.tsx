import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CanvasAssetReference } from '@/components/paradigms/canvas-model'
import { ParadigmDraftCanvas } from '@/components/paradigms/ParadigmDraftCanvas'
import type { ParadigmDraft } from '@/lib/api'

const { createDraftMock, createMock, pushMock, toastError, toastSuccess } = vi.hoisted(() => ({
    createDraftMock: vi.fn(),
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
                createDraft: createDraftMock,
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

const assets: CanvasAssetReference[] = [
    { asset_kind: 'codeset', id: 'c1', name: 'Alpha' },
    { asset_kind: 'document', id: 'd1', name: 'Beta', description: 'second' },
]

const draftA: ParadigmDraft = { title: 'Draft A', summary: 'sa', body_markdown: 'ba', applicability: 'aa' }
const draftB: ParadigmDraft = { title: 'Draft B', summary: 'sb', body_markdown: 'bb', applicability: 'ab' }

afterEach(() => {
    vi.clearAllMocks()
})

describe('empty selection guidance', () => {
    it('never calls createDraft and renders a recoverable guidance state', () => {
        render(<ParadigmDraftCanvas assets={[]} backHref="/paradigms" />)

        expect(createDraftMock).not.toHaveBeenCalled()
        expect(screen.getByText('paradigms.canvas.emptyTitle')).toBeTruthy()
        expect(screen.getByText('paradigms.canvas.emptyDescription')).toBeTruthy()

        fireEvent.click(screen.getByText('paradigms.canvas.backToSources'))
        expect(pushMock).toHaveBeenCalledWith('/paradigms')
    })

    it('uses the provided safe from path for the back CTA', () => {
        render(<ParadigmDraftCanvas assets={[]} backHref="/diagram-sets" />)

        fireEvent.click(screen.getByText('paradigms.canvas.backToSources'))
        expect(pushMock).toHaveBeenCalledWith('/diagram-sets')
    })

    it('shows the invalid-handoff copy when a selection_key failed to resolve', () => {
        render(<ParadigmDraftCanvas assets={[]} backHref="/paradigms" handoffFailed />)

        expect(createDraftMock).not.toHaveBeenCalled()
        expect(screen.getByText('paradigms.canvas.handoffInvalid')).toBeTruthy()
    })
})

describe('draft request lifecycle', () => {
    it('passes an AbortSignal to api.paradigms.createDraft', async () => {
        createDraftMock.mockResolvedValue(draftA)

        render(<ParadigmDraftCanvas assets={assets} backHref="/paradigms" />)

        await waitFor(() => expect(createDraftMock).toHaveBeenCalledTimes(1))
        const options = createDraftMock.mock.calls[0][1] as { signal?: AbortSignal }
        expect(options?.signal).toBeInstanceOf(AbortSignal)
    })

    it('keeps Save disabled while drafting', async () => {
        createDraftMock.mockImplementation(() => new Promise<ParadigmDraft>(() => {}))

        render(<ParadigmDraftCanvas assets={assets} backHref="/paradigms" />)

        await waitFor(() => expect(createDraftMock).toHaveBeenCalledTimes(1))
        const saveButton = screen.getByText('paradigms.canvas.saveAndLink:2').closest('button')
        expect(saveButton?.disabled).toBe(true)
    })

    it('cancel button aborts the in-flight request without a failure toast and keeps the draft', async () => {
        createDraftMock.mockImplementation((_data: unknown, options?: { signal?: AbortSignal }) => new Promise<ParadigmDraft>((_resolve, reject) => {
            options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }))

        render(<ParadigmDraftCanvas assets={assets} backHref="/paradigms" />)

        await waitFor(() => expect(screen.getByText('paradigms.canvas.cancelDraft')).toBeTruthy())
        fireEvent.click(screen.getByText('paradigms.canvas.cancelDraft'))

        await waitFor(() => expect(screen.queryByText('paradigms.canvas.cancelDraft')).toBeNull())
        expect(toastError).not.toHaveBeenCalled()
        // drafting 结束：Redraft 恢复可点，Save 不再被 drafting 锁住。
        const redraft = screen.getByText('paradigms.canvas.redraft').closest('button')
        expect(redraft?.disabled).toBe(false)
    })

    it('a late response from a superseded request never overwrites the newer draft', async () => {
        const resolvers: Array<(draft: ParadigmDraft) => void> = []
        createDraftMock.mockImplementation(() => new Promise<ParadigmDraft>((resolve) => {
            resolvers.push(resolve)
        }))

        render(<ParadigmDraftCanvas assets={assets} backHref="/paradigms" />)

        // 第一轮起草在飞 → 取消 → 立刻 Redraft 第二轮。
        await waitFor(() => expect(createDraftMock).toHaveBeenCalledTimes(1))
        fireEvent.click(screen.getByText('paradigms.canvas.cancelDraft'))
        await waitFor(() => expect(screen.queryByText('paradigms.canvas.cancelDraft')).toBeNull())
        fireEvent.click(screen.getByText('paradigms.canvas.redraft'))
        await waitFor(() => expect(createDraftMock).toHaveBeenCalledTimes(2))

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

    it('aborts the in-flight request on unmount', async () => {
        let capturedSignal: AbortSignal | undefined
        createDraftMock.mockImplementation((_data: unknown, options?: { signal?: AbortSignal }) => {
            capturedSignal = options?.signal
            return new Promise<ParadigmDraft>(() => {})
        })

        const { unmount } = render(<ParadigmDraftCanvas assets={assets} backHref="/paradigms" />)

        await waitFor(() => expect(createDraftMock).toHaveBeenCalledTimes(1))
        expect(capturedSignal?.aborted).toBe(false)
        unmount()
        expect(capturedSignal?.aborted).toBe(true)
    })
})

describe('mobile source assets aside', () => {
    it('renders a collapsible toggle with aria-expanded / aria-controls', async () => {
        createDraftMock.mockResolvedValue(draftA)

        render(<ParadigmDraftCanvas assets={assets} backHref="/paradigms" />)

        const toggle = screen.getByRole('button', { name: /paradigms\.canvas\.sourceAssets:2/ })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        const panelId = toggle.getAttribute('aria-controls')
        expect(panelId).toBeTruthy()
        expect(document.getElementById(panelId!)).not.toBeNull()

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
    })
})
