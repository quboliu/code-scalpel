import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CodesetsPage from '@/app/(dashboard)/codesets/page'
import { NewCodesetDialog } from '@/app/(dashboard)/codesets/_components/new-codeset-dialog'

const mocks = vi.hoisted(() => ({
    search: '',
    push: vi.fn(),
    replace: vi.fn(),
    listAll: vi.fn(),
    getProject: vi.fn(),
    createProject: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    buildDraftHref: vi.fn(() => ({ ok: true as const, via: 'url' as const, href: '/paradigms/draft?assets=x' })),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
    useSearchParams: () => new URLSearchParams(mocks.search),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key} ${JSON.stringify(vars)}` : key,
    }),
}))

// useEnumLabel 只消费 useTranslations；has 恒 false 时回退到传入的 fallback 文案。
vi.mock('next-intl', () => ({
    useTranslations: () => Object.assign((key: string) => key, { has: () => false }),
}))

vi.mock('@/lib/api', () => {
    class ApiError extends Error {
        status: number
        constructor(status: number, message: string) {
            super(message)
            this.status = status
        }
    }
    return {
        ApiError,
        api: {
            projects: {
                listAll: mocks.listAll,
                get: mocks.getProject,
                create: mocks.createProject,
            },
        },
    }
})

vi.mock('sonner', () => ({
    toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

vi.mock('@/modules/paradigms/draft-navigation', () => ({
    buildDraftHref: mocks.buildDraftHref,
}))

// 重型/与本批契约无关的子组件收敛为桩件，聚焦页面自身行为。
vi.mock('@/components/hf/FilterRail', () => ({ FilterRail: () => null }))
vi.mock('@/app/(dashboard)/codesets/_components/codeset-filter-chips', () => ({ CodesetFilterChips: () => null }))
vi.mock('@/components/paradigms', () => ({
    ParadigmViewTitle: ({ instanceLabel, instanceCount }: { instanceLabel: ReactNode; instanceCount: ReactNode }) => (
        <div>
            <span>{instanceLabel}</span>
            <span>{instanceCount}</span>
        </div>
    ),
}))
vi.mock('@/components/codeset-workspace/AnimatedSegmentedSwitch', () => ({
    AnimatedSegmentedSwitch: ({ activeKey, onChange, items }: {
        activeKey: string
        onChange: (key: string) => void
        items: { key: string; label: string }[]
    }) => (
        <div>
            {items.map((item) => (
                <button key={item.key} type="button" aria-pressed={activeKey === item.key} onClick={() => onChange(item.key)}>
                    {item.label}
                </button>
            ))}
        </div>
    ),
}))

function makeProjects(count: number) {
    return Array.from({ length: count }, (_, i) => ({
        id: `p-${i}`,
        name: `project-${i}`,
        description: `desc ${i}`,
        visibility: 'private',
        source_type: 'zip_upload',
        language: 'go',
        analysis_status: 'analyzed',
        updated_at: '2026-07-01T00:00:00Z',
    }))
}

function renderWithClient(ui: ReactElement) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

function renderPage() {
    return renderWithClient(<CodesetsPage />)
}

// 与仓库既有表单测试同一惯例：jsdom 下直接 submit 表单，而非依赖点击提交按钮的隐式提交。
function submitNewCodesetForm() {
    const submitButton = screen.getByRole('button', { name: 'newProject.create' })
    const form = submitButton.closest('form')
    expect(form).not.toBeNull()
    fireEvent.submit(form as HTMLFormElement)
}

describe('/codesets 列表 UIUX（T8-E）', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.push.mockClear()
        mocks.replace.mockClear()
        mocks.listAll.mockReset()
        mocks.getProject.mockReset()
        mocks.createProject.mockReset()
        mocks.toastSuccess.mockClear()
        mocks.toastError.mockClear()
        mocks.buildDraftHref.mockClear()
        mocks.getProject.mockResolvedValue({ id: 'p-0' })
    })

    afterEach(() => cleanup())

    it('工具栏使用本地化的 SearchInput：aria label 与清除键', async () => {
        mocks.listAll.mockResolvedValue({ projects: makeProjects(2), total: 2 })
        renderPage()

        const searchbox = await screen.findByRole('searchbox', { name: 'projects.searchAriaLabel' })
        fireEvent.change(searchbox, { target: { value: 'abc' } })

        const clearButton = screen.getByRole('button', { name: 'projects.clearSearch' })
        fireEvent.click(clearButton)

        expect((searchbox as HTMLInputElement).value).toBe('')
        expect(screen.queryByRole('button', { name: 'projects.clearSearch' })).toBeNull()
    })

    it('加载失败展示 ErrorState（role=alert），重试按钮真实调用 refetch', async () => {
        mocks.listAll.mockRejectedValue(new Error('network down'))
        renderPage()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('projects.failedToLoad')
        expect(alert.textContent).toContain('projects.loadErrorDescription')
        expect(alert.textContent).toContain('network down')
        expect(mocks.listAll).toHaveBeenCalledTimes(1)

        fireEvent.click(screen.getByRole('button', { name: 'common.retry' }))

        await waitFor(() => expect(mocks.listAll).toHaveBeenCalledTimes(2))
    })

    it('超过 60 条分批渲染：初始 60、显示更多带剩余量、筛选变化重置', async () => {
        mocks.listAll.mockResolvedValue({ projects: makeProjects(130), total: 130 })
        renderPage()

        // 初始仅渲染首批 60 条
        await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(60))
        const showMore = screen.getByRole('button', { name: /projects\.showMore/ })
        expect(showMore.textContent).toContain('"count":70')

        // 显示更多：再追加 60 条
        fireEvent.click(showMore)
        await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(120))
        expect(screen.getByRole('button', { name: /projects\.showMore/ }).textContent).toContain('"count":10')

        // 筛选（搜索）变化后重置回首批：41 条匹配（project-1、project-10..19、project-100..129），不再出现「显示更多」
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'project-1' } })
        await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(41))
        expect(screen.queryByRole('button', { name: /projects\.showMore/ })).toBeNull()
    })

    it('结果不足 60 条时不出现「显示更多」', async () => {
        mocks.listAll.mockResolvedValue({ projects: makeProjects(3), total: 3 })
        renderPage()

        await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(3))
        expect(screen.queryByRole('button', { name: /projects\.showMore/ })).toBeNull()
    })

    it('圈选模式：提示横幅、SelectionActionBar、清除与 ESC 退出', async () => {
        mocks.listAll.mockResolvedValue({ projects: makeProjects(2), total: 2 })
        renderPage()

        await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(2))
        expect(screen.queryByRole('status')).toBeNull()

        // 进入圈选模式 → 可见的 aria-live 提示横幅
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.distill' }))
        const banner = screen.getByRole('status')
        expect(banner.getAttribute('aria-live')).toBe('polite')
        expect(banner.textContent).toContain('projects.selectionModeHint')

        // 点击卡片选择 → SelectionActionBar（region）与本地化计数出现
        fireEvent.click(screen.getByRole('button', { name: /project-0/ }))
        const region = screen.getByRole('region', { name: 'projects.selectionBarLabel' })
        expect(region.textContent).toContain('projects.selectedCount {"count":1}')

        // 清除选择 → 操作条消失，仍停留在圈选模式
        fireEvent.click(screen.getByRole('button', { name: 'cards.common.clearSelection' }))
        expect(screen.queryByRole('region')).toBeNull()
        expect(screen.getByRole('status')).toBeTruthy()

        // 重新选择后 ESC → 清空选择并恢复常规模式
        fireEvent.click(screen.getByRole('button', { name: /project-0/ }))
        expect(screen.getByRole('region')).toBeTruthy()
        fireEvent.keyDown(window, { key: 'Escape' })
        expect(screen.queryByRole('status')).toBeNull()
        expect(screen.queryByRole('region')).toBeNull()
        expect(screen.getAllByRole('link')).toHaveLength(2)
    })

    it('正常 Link 在 hover 与 focus 时预取详情；圈选模式不预取', async () => {
        mocks.listAll.mockResolvedValue({ projects: makeProjects(2), total: 2 })
        renderPage()

        const link = await screen.findByRole('link', { name: 'project-0' })

        fireEvent.mouseEnter(link)
        await waitFor(() => expect(mocks.getProject).toHaveBeenCalledWith('p-0'))
        await act(async () => {})

        fireEvent.focus(link)
        await waitFor(() => expect(mocks.getProject).toHaveBeenCalledTimes(2))

        // 圈选模式下卡片渲染为 button，不触发预取
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.distill' }))
        mocks.getProject.mockClear()
        fireEvent.mouseEnter(screen.getByRole('button', { name: /project-0/ }))
        await act(async () => {})
        expect(mocks.getProject).not.toHaveBeenCalled()
    })

    it('?new=1 自动打开新建弹窗，name 字段成为焦点并清理 URL 参数', async () => {
        mocks.search = 'new=1'
        mocks.listAll.mockResolvedValue({ projects: makeProjects(1), total: 1 })
        renderPage()

        await screen.findByTestId('new-codeset-dialog')
        expect(mocks.replace).toHaveBeenCalledWith('/codesets', { scroll: false })

        const nameInput = screen.getByLabelText('newProject.name')
        await waitFor(() => expect(document.activeElement).toBe(nameInput))
    })
})

describe('NewCodesetDialog（T8-E）', () => {
    beforeEach(() => {
        mocks.push.mockClear()
        mocks.createProject.mockReset()
        mocks.toastSuccess.mockClear()
        mocks.toastError.mockClear()
    })

    afterEach(() => cleanup())

    it('空白 name 前端拦截：role=alert 本地化错误且不发请求', async () => {
        renderWithClient(<NewCodesetDialog open onOpenChange={() => {}} />)

        fireEvent.change(screen.getByLabelText('newProject.name'), { target: { value: '   ' } })
        submitNewCodesetForm()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('newProject.nameRequired')
        expect(mocks.createProject).not.toHaveBeenCalled()
    })

    it('超长 name 前端拦截：本地化长度错误且不发请求', async () => {
        renderWithClient(<NewCodesetDialog open onOpenChange={() => {}} />)

        fireEvent.change(screen.getByLabelText('newProject.name'), { target: { value: 'a'.repeat(256) } })
        submitNewCodesetForm()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('newProject.nameTooLong')
        expect(mocks.createProject).not.toHaveBeenCalled()
    })

    it('提交 payload 的 name 为 trim 后值；成功先 toast 再跳转详情', async () => {
        mocks.createProject.mockResolvedValue({ id: 'new-1' })
        renderWithClient(<NewCodesetDialog open onOpenChange={() => {}} />)

        fireEvent.change(screen.getByLabelText('newProject.name'), { target: { value: '  my-project  ' } })
        submitNewCodesetForm()

        await waitFor(() => expect(mocks.createProject).toHaveBeenCalledTimes(1))
        expect(mocks.createProject.mock.calls[0][0].name).toBe('my-project')

        await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('newProject.createSuccess'))
        expect(mocks.push).toHaveBeenCalledWith('/codesets/new-1')
    })

    it('切换到 Git 导入：URL 字段具可视 label、自动聚焦并展示 https 协议提示', async () => {
        renderWithClient(<NewCodesetDialog open onOpenChange={() => {}} />)

        expect(screen.queryByLabelText('newProject.sourceUrl')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'newProject.gitImport' }))

        const urlInput = await screen.findByLabelText('newProject.sourceUrl')
        await waitFor(() => expect(document.activeElement).toBe(urlInput))
        expect(screen.getByText('newProject.gitUrlProtocolHint')).toBeTruthy()
    })
})
