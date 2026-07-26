import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ParadigmDetailPage from '@/modules/paradigms/pages/detail-page'

const mocks = vi.hoisted(() => ({
    fetchLinkedAssets: vi.fn(),
    getParadigm: vi.fn(),
    listVersions: vi.fn(),
    updateParadigm: vi.fn(),
    freezeVersion: vi.fn(),
    routerPush: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'paradigm-1' }),
    useRouter: () => ({ push: mocks.routerPush }),
}))

vi.mock('next/link', () => ({
    default: ({ href, children, ...props }: any) => (
        <a href={href} {...props}>{children}</a>
    ),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key} ${JSON.stringify(vars)}` : key,
    }),
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: (selector: (state: { user: { id: string } }) => unknown) =>
        selector({ user: { id: 'owner-1' } }),
}))

vi.mock('@/lib/api', () => ({
    api: {
        paradigms: {
            get: mocks.getParadigm,
            listVersions: mocks.listVersions,
            update: mocks.updateParadigm,
            freezeVersion: mocks.freezeVersion,
        },
    },
}))

vi.mock('@/components/paradigms', () => {
    const Icon = () => null
    return {
        currentParadigmVersionNo: () => 2,
        fetchLinkedAssets: mocks.fetchLinkedAssets,
        PARADIGM_KIND_ICONS: { codeset: Icon, document: Icon, diagram: Icon },
        ParadigmGlyph: Icon,
        ParadigmKindBadge: Icon,
        ParadigmMarkdown: ({ className, markdown }: { className?: string; markdown: string }) => (
            <div data-testid="markdown" className={className}>
                {markdown}
            </div>
        ),
        ParadigmOriginBadge: Icon,
    }
})

const PARADIGM = {
    id: 'paradigm-1',
    owner_id: 'owner-1',
    title: 'Test paradigm',
    summary: 'Summary',
    body_markdown: '# Body',
    applicability: '',
    target_kind: 'codeset',
    origin: 'user',
    user_edited: false,
    updated_at: '2026-07-20T00:00:00Z',
}

const VERSIONS = {
    versions: [
        { id: 'ver-1', version_no: 2, body_markdown: '# Old body', label: 'baseline' },
    ],
}

function renderPage() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    return render(
        <QueryClientProvider client={queryClient}>
            <ParadigmDetailPage />
        </QueryClientProvider>,
    )
}

async function renderLoaded() {
    const utils = renderPage()
    await screen.findByText('Test paradigm')
    return utils
}

async function enterEditAndType() {
    fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.edit' }))
    const titleInput = await screen.findByLabelText('paradigms.fields.title')
    fireEvent.change(titleInput, { target: { value: 'Changed title' } })
    return titleInput
}

describe('/paradigms/[id] T9-B', () => {
    beforeEach(() => {
        mocks.fetchLinkedAssets.mockReset().mockResolvedValue({ assets: [] })
        mocks.getParadigm.mockReset().mockResolvedValue({ ...PARADIGM })
        mocks.listVersions.mockReset().mockResolvedValue(VERSIONS)
        mocks.updateParadigm.mockReset().mockResolvedValue({})
        mocks.freezeVersion.mockReset().mockResolvedValue({})
        mocks.routerPush.mockReset()
    })

    it('#1 冻结必经确认：先弹 ConfirmDialog 且说明新版本号，确认才调用 freezeVersion', async () => {
        await renderLoaded()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.freeze' }))
        const dialog = await screen.findByRole('dialog', { name: 'paradigms.detail.freezeConfirmTitle' })
        expect(dialog.textContent).toContain('paradigms.detail.freezeConfirmDescription')
        expect(dialog.textContent).toContain('"version":3')
        expect(mocks.freezeVersion).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.freezeConfirmLabel' }))
        await waitFor(() => expect(mocks.freezeVersion).toHaveBeenCalledTimes(1))
    })

    it('#1 冻结确认可取消：取消后不调用 freezeVersion', async () => {
        await renderLoaded()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.freeze' }))
        await screen.findByRole('dialog')
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.confirmCancel' }))

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(mocks.freezeVersion).not.toHaveBeenCalled()
    })

    it('#1 owner 操作区上移为 aside 首卡', async () => {
        await renderLoaded()

        const actionsHeading = screen.getByText('paradigms.detail.actionsTitle')
        const metadataHeading = screen.getByText('paradigms.detail.metadataTitle')
        const position = actionsHeading.compareDocumentPosition(metadataHeading)
        expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('#2 选择旧版本后出现 role=status 显性横幅，点击「回到当前」恢复', async () => {
        await renderLoaded()
        expect(screen.queryByRole('status')).toBeNull()

        fireEvent.change(screen.getByRole('combobox', { name: 'paradigms.detail.versionSelectLabel' }), {
            target: { value: 'ver-1' },
        })

        const banner = await screen.findByRole('status')
        expect(banner.textContent).toContain('paradigms.detail.viewingVersionBanner')
        expect(banner.textContent).toContain('"version":2')
        expect(screen.getByTestId('markdown').textContent).toBe('# Old body')

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.backToCurrentVersion' }))
        await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
        expect(screen.getByTestId('markdown').textContent).toBe('# Body')
    })

    it('#4 正文收敛 max-w-[820px]，不再传 max-w-none', async () => {
        await renderLoaded()
        expect(screen.getByTestId('markdown').className).toContain('max-w-[820px]')
        expect(screen.getByTestId('markdown').className).not.toContain('max-w-none')
    })

    it('#4 进入编辑焦点落在首字段，取消后焦点回正文顶部', async () => {
        const { container } = await renderLoaded()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.edit' }))
        const titleInput = await screen.findByLabelText('paradigms.fields.title')
        expect(document.activeElement).toBe(titleInput)

        // 未改动时取消：直接退出、不弹确认。
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.cancel' }))
        await screen.findByTestId('markdown')
        expect(screen.queryByRole('dialog')).toBeNull()

        const bodyTop = container.querySelector('[tabindex="-1"]')
        expect(bodyTop).not.toBeNull()
        expect(document.activeElement).toBe(bodyTop)
    })

    it('#5 dirty 时取消编辑先经确认；确认放弃后退出编辑', async () => {
        await renderLoaded()
        await enterEditAndType()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.cancel' }))
        const dialog = await screen.findByRole('dialog', { name: 'paradigms.detail.unsavedTitle' })
        expect(dialog.textContent).toContain('paradigms.detail.unsavedDescription')
        // 表单仍在（未退出编辑）。
        expect(screen.getByLabelText('paradigms.fields.title')).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.unsavedConfirm' }))
        await screen.findByTestId('markdown')
        expect(screen.queryByLabelText('paradigms.fields.title')).toBeNull()
        expect(mocks.updateParadigm).not.toHaveBeenCalled()
    })

    it('#5 dirty 时取消确认可反悔：留在编辑态且内容不丢', async () => {
        await renderLoaded()
        await enterEditAndType()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.cancel' }))
        await screen.findByRole('dialog')
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.confirmCancel' }))

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        const titleInput = screen.getByLabelText('paradigms.fields.title') as HTMLInputElement
        expect(titleInput.value).toBe('Changed title')
    })

    it('#5 dirty 时 beforeunload 被阻止，干净后不阻止', async () => {
        await renderLoaded()
        await enterEditAndType()

        const blocked = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(blocked)
        expect(blocked.defaultPrevented).toBe(true)

        // 确认放弃后退出编辑，beforeunload 不再拦截。
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.cancel' }))
        await screen.findByRole('dialog')
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.unsavedConfirm' }))
        await screen.findByTestId('markdown')

        const free = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(free)
        expect(free.defaultPrevented).toBe(false)
    })

    it('#5 dirty 时拦截站内锚点导航，确认后 router.push 到目标', async () => {
        mocks.fetchLinkedAssets.mockResolvedValue({
            assets: [
                { link: { id: 'link-1', asset_kind: 'codeset' }, title: 'Linked codeset', href: '/codesets/c-1' },
            ],
        })
        await renderLoaded()
        await screen.findByText('Linked codeset')
        await enterEditAndType()

        fireEvent.click(screen.getByText('Linked codeset'))
        await screen.findByRole('dialog', { name: 'paradigms.detail.unsavedTitle' })
        expect(mocks.routerPush).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.detail.unsavedConfirm' }))
        await waitFor(() => expect(mocks.routerPush).toHaveBeenCalledWith('/codesets/c-1'))
    })

    it('#5 干净时站内导航不被拦截', async () => {
        mocks.fetchLinkedAssets.mockResolvedValue({
            assets: [
                { link: { id: 'link-1', asset_kind: 'codeset' }, title: 'Linked codeset', href: '/codesets/c-1' },
            ],
        })
        await renderLoaded()
        const link = await screen.findByText('Linked codeset')

        // 未进入编辑：点击不应弹确认。
        fireEvent.click(link)
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(mocks.routerPush).not.toHaveBeenCalled()
    })

    it('非 owner 不渲染任何写操作入口', async () => {
        mocks.getParadigm.mockResolvedValue({ ...PARADIGM, owner_id: 'someone-else' })
        await renderLoaded()

        expect(screen.queryByText('paradigms.detail.actionsTitle')).toBeNull()
        expect(screen.queryByRole('button', { name: 'paradigms.actions.edit' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'paradigms.actions.freeze' })).toBeNull()
    })
})
