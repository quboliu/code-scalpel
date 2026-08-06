import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
    ParadigmPeekProvider,
    useParadigmPeek,
} from '@/components/paradigms/ParadigmPeekDrawer'
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    api,
    type Paradigm,
    type ParadigmAssetLink,
    type ParadigmFrozenVersion,
    type User,
} from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'

const fetchLinkedAssets = vi.hoisted(() => vi.fn())

vi.mock('@/components/paradigms/linked-assets', () => ({
    fetchLinkedAssets,
}))

vi.mock('@/components/doc-collection/MarkdownView', () => ({
    MarkdownView: ({ markdown }: { markdown: string }) => <div>{markdown}</div>,
}))

const translations = vi.hoisted<Record<string, string>>(() => ({
    'paradigms.moduleLabel': 'Paradigms',
    'paradigms.targetKind.document': 'Document',
    'paradigms.origin.user': 'Handmade',
    'paradigms.assetKind.document': 'Documents',
    'paradigms.filters.public': 'Public',
    'paradigms.peek.linkedTitle': 'Linked instances',
    'paradigms.peek.linkedEmpty': 'No linked instances yet',
    'paradigms.peek.export': 'Export Markdown',
    'paradigms.peek.edit': 'Edit',
    'paradigms.peek.fuse': 'Fuse',
    'paradigms.peek.close': 'Close',
    'paradigms.peek.loadErrorTitle': 'Failed to load paradigm',
    'paradigms.space.linksError': 'Failed to load linked instances.',
    'paradigms.actions.retry': 'Retry',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => translations[key] ?? key,
    }),
}))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            paradigms: {
                ...actual.api.paradigms,
                get: vi.fn(),
                listVersions: vi.fn(),
            },
        },
    }
})

const paradigm: Paradigm = {
    id: '11111111-1111-4111-8111-111111111111',
    owner_id: '22222222-2222-4222-8222-222222222222',
    visibility: 'public',
    target_kind: 'document',
    origin: 'user',
    title: 'Evidence-first engineering',
    summary: 'Lead with evidence and make the reasoning inspectable.',
    body_markdown: '## Principle\n\nShow the evidence before the conclusion.',
    engine: null,
    applicability: 'Engineering documentation',
    user_edited: true,
    forked_from: null,
    published_version_id: null,
    source_meta: {},
    created_at: '2026-07-15T00:00:00Z',
    updated_at: '2026-07-16T00:00:00Z',
}

const version: ParadigmFrozenVersion = {
    id: '33333333-3333-4333-8333-333333333333',
    paradigm_id: paradigm.id,
    version_no: 4,
    body_markdown: paradigm.body_markdown,
    label: '',
    created_by: paradigm.owner_id,
    created_at: '2026-07-16T00:00:00Z',
}

const assetLink: ParadigmAssetLink = {
    id: '44444444-4444-4444-8444-444444444444',
    paradigm_id: paradigm.id,
    asset_kind: 'document',
    asset_id: '55555555-5555-4555-8555-555555555555',
    link_origin: 'manual',
    created_by: paradigm.owner_id,
    created_at: '2026-07-16T00:00:00Z',
}

function PeekTrigger() {
    const { openParadigm } = useParadigmPeek()
    return (
        <button type="button" onClick={() => openParadigm(paradigm.id)}>
            Open peek
        </button>
    )
}

function renderPeek() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    return render(
        <QueryClientProvider client={queryClient}>
            <ParadigmPeekProvider>
                <PeekTrigger />
            </ParadigmPeekProvider>
        </QueryClientProvider>,
    )
}

describe('ParadigmPeekDrawer', () => {
    beforeEach(() => {
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
            callback(performance.now())
            return 1
        })
        vi.stubGlobal('cancelAnimationFrame', vi.fn())
        window.history.replaceState({}, '', '/workspace?view=grid')
        document.body.style.overflow = ''
        useAuthStore.setState({
            user: { id: 'viewer-user' } as User,
        })
        vi.mocked(api.paradigms.get).mockResolvedValue(paradigm)
        vi.mocked(api.paradigms.listVersions).mockResolvedValue({
            versions: [version],
            total: 1,
        })
        fetchLinkedAssets.mockResolvedValue({
            links: [assetLink],
            total: 1,
            assets: [{
                link: assetLink,
                title: 'Architecture notes',
                href: `/doc-collections/${assetLink.asset_id}`,
            }],
        })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.clearAllMocks()
        window.history.replaceState({}, '', '/')
        document.body.style.overflow = ''
        document.body.style.pointerEvents = ''
        useAuthStore.setState({ user: null })
    })

    it('openParadigm 打开抽屉并渲染标题、徽章和版本', async () => {
        renderPeek()

        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))

        expect(await screen.findByRole('dialog', { name: paradigm.title })).toBeTruthy()
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
        expect(screen.getByText('Document')).toBeTruthy()
        expect(screen.getByText('Handmade')).toBeTruthy()
        expect(screen.getByText('v4')).toBeTruthy()
        expect(screen.getByText('Public')).toBeTruthy()
        expect(screen.getByText(/Show the evidence before the conclusion/)).toBeTruthy()
    })

    it('渲染绑定实例列表并保留正确实例 href', async () => {
        renderPeek()
        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))

        const asset = await screen.findByRole('link', { name: /Architecture notes/ })

        expect(asset.getAttribute('href')).toBe(`/doc-collections/${assetLink.asset_id}`)
        expect(screen.getByText(/Linked instances \(1\)/)).toBeTruthy()
    })

    it('非 owner 隐藏编辑入口，owner 可见', async () => {
        renderPeek()
        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))
        await screen.findByRole('dialog', { name: paradigm.title })

        expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()

        act(() => {
            useAuthStore.setState({
                user: { id: paradigm.owner_id } as User,
            })
        })

        const editLink = await screen.findByRole('link', { name: 'Edit' })
        expect(editLink.getAttribute('href')).toBe(`/paradigms/${paradigm.id}`)
    })

    it('ESC、X 和背板都能关闭抽屉', async () => {
        renderPeek()

        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))
        await screen.findByRole('dialog', { name: paradigm.title })
        fireEvent.keyDown(document, { key: 'Escape' })
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))
        await screen.findByRole('dialog', { name: paradigm.title })
        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))
        const dialog = await screen.findByRole('dialog', { name: paradigm.title })
        fireEvent.click(dialog.firstElementChild as Element)
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('打开和关闭时写入、移除 paradigm 参数并保留其它 URL 状态', async () => {
        window.history.replaceState({}, '', '/workspace?view=grid#context')
        renderPeek()

        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))

        await screen.findByRole('dialog', { name: paradigm.title })
        expect(window.location.pathname).toBe('/workspace')
        expect(new URLSearchParams(window.location.search).get('view')).toBe('grid')
        expect(new URLSearchParams(window.location.search).get('paradigm')).toBe(paradigm.id)
        expect(window.location.hash).toBe('#context')
        expect(document.body.style.overflow).toBe('hidden')

        fireEvent.click(screen.getByRole('button', { name: 'Close' }))

        expect(new URLSearchParams(window.location.search).get('view')).toBe('grid')
        expect(new URLSearchParams(window.location.search).has('paradigm')).toBe(false)
        expect(window.location.hash).toBe('#context')
        expect(document.body.style.overflow).toBe('')
    })

    it('挂载时从 paradigm 深链参数还原抽屉', async () => {
        window.history.replaceState({}, '', `/workspace?paradigm=${paradigm.id}`)

        renderPeek()

        expect(await screen.findByRole('dialog', { name: paradigm.title })).toBeTruthy()
    })

    it('从既有 Dialog 打开时 ESC 只关闭顶层速览', async () => {
        const underlyingOpenChange = vi.fn()
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
        render(
            <QueryClientProvider client={queryClient}>
                <ParadigmPeekProvider>
                    <Dialog open onOpenChange={underlyingOpenChange}>
                        <DialogContent aria-describedby={undefined}>
                            <DialogTitle>Diagram detail</DialogTitle>
                            <PeekTrigger />
                        </DialogContent>
                    </Dialog>
                </ParadigmPeekProvider>
            </QueryClientProvider>,
        )

        fireEvent.click(screen.getByRole('button', { name: 'Open peek' }))
        await screen.findByRole('dialog', { name: paradigm.title })

        fireEvent.keyDown(document, { key: 'Escape' })

        await waitFor(() => {
            expect(screen.queryByRole('dialog', { name: paradigm.title })).toBeNull()
        })
        expect(screen.getByRole('dialog', { name: 'Diagram detail' })).toBeTruthy()
        expect(underlyingOpenChange).not.toHaveBeenCalled()
    })
})
