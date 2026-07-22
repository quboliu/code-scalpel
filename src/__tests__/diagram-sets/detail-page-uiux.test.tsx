import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import DiagramSetDetailPage from '@/modules/diagram-sets/pages/detail-page'

// ── hoisted mocks ────────────────────────────────────────────────────────────
const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    projectsList: vi.fn(),
    diagramGet: vi.fn(),
    versionsList: vi.fn(),
    createVersion: vi.fn(),
    bindDiagramSet: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'ds-1' }),
    useRouter: () => ({ push: mocks.push }),
}))

vi.mock('next/link', () => ({
    default: ({ href, children, ...props }: any) => (
        <a href={href} {...props}>{children}</a>
    ),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        // key 直通 + vars 序列化，断言不依赖真实文案。
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key} ${JSON.stringify(vars)}` : key,
    }),
}))

vi.mock('sonner', () => ({
    toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

vi.mock('@/lib/api', () => ({
    api: {
        projects: { list: (...args: unknown[]) => mocks.projectsList(...args) },
        diagramSets: {
            get: (...args: unknown[]) => mocks.diagramGet(...args),
            versions: (...args: unknown[]) => mocks.versionsList(...args),
            createVersion: (...args: unknown[]) => mocks.createVersion(...args),
        },
        workspace: { bindDiagramSet: (...args: unknown[]) => mocks.bindDiagramSet(...args) },
    },
}))

vi.mock('@/components/graph-renderer', () => ({
    GraphRenderer: (props: { source: string }) => <div data-testid="graph-preview">{props.source}</div>,
    ENGINE_META: {
        mermaid: { icon: 'M', label: 'Mermaid' },
        graphviz: { icon: 'G', label: 'Graphviz' },
        d2: { icon: 'D', label: 'D2' },
        plantuml: { icon: 'P', label: 'PlantUML' },
    },
}))

vi.mock('@/components/graph-renderer/param-panel', () => ({
    ParamPanel: (props: { onChange: (group: string, key: string, value: unknown) => void }) => (
        <button data-testid="param-bump" onClick={() => props.onChange('theme', 'theme', 'forest')}>
            bump
        </button>
    ),
    // 确定性简化版序列化：theme.theme → init 前缀，其他 → 空。
    serializeParams: (_engine: string, params: Record<string, Record<string, unknown>>) => {
        const theme = params?.theme?.theme
        return typeof theme === 'string' && theme ? `%%{init: {"theme":"${theme}"}}%%\n` : ''
    },
}))

vi.mock('@/components/paradigms/ParadigmSoulStrip', () => ({ ParadigmSoulStrip: () => null }))

// ── fixtures ─────────────────────────────────────────────────────────────────
const diagram = {
    id: 'ds-1',
    owner_id: 'u1',
    name: 'Flow Diagram',
    engine: 'mermaid',
    source: 'graph TD; A-->B;',
    source_kind: 'user',
    tags: [],
    visibility: 'private',
    can_edit: true,
    latest_version_no: 3,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
}

const versionLatest = {
    id: 'v3',
    diagram_set_id: 'ds-1',
    version_no: 3,
    title: 'Latest checkpoint',
    system_prompt: '',
    instruction_prompt: '',
    content_schema: {},
    template_body: 'graph TD; A-->B;',
    theme_config: { params: { theme: { theme: 'dark' } } },
    validation_rules: {},
    is_default: true,
    created_at: '2026-01-02T00:00:00Z',
}

const versionOld = {
    ...versionLatest,
    id: 'v2',
    version_no: 2,
    title: 'Old checkpoint',
    template_body: 'graph TD; X-->Y;',
    theme_config: { params: { theme: { theme: 'forest' } } },
}

const versionWeird = {
    ...versionLatest,
    id: 'v1',
    version_no: 1,
    title: 'Weird checkpoint',
    template_body: 'graph TD; Z-->Z;',
    theme_config: ['not', 'a', 'record'],
}

function renderPage() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    return render(
        <QueryClientProvider client={client}>
            <DiagramSetDetailPage />
        </QueryClientProvider>,
    )
}

const sourceEditor = () => screen.getByLabelText(/sourceEditorLabel/) as HTMLTextAreaElement
const previewText = () => screen.getByTestId('graph-preview').textContent ?? ''

beforeEach(() => {
    vi.clearAllMocks()
    mocks.projectsList.mockResolvedValue({ projects: [{ id: 'p1', name: 'Alpha Codeset' }] })
    mocks.diagramGet.mockResolvedValue(diagram)
    mocks.versionsList.mockResolvedValue({ versions: [versionLatest, versionOld, versionWeird], total: 3 })
    mocks.createVersion.mockResolvedValue({})
    mocks.bindDiagramSet.mockResolvedValue({})
})

afterEach(() => {
    vi.useRealTimers()
})

describe('/diagram-sets/[id] detail page UIUX (T7-J)', () => {
    it('#1 播种后立即可预览；源码与参数改动共用 350ms 预览 debounce，卸载后不再 set state', async () => {
        const { unmount } = renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')

        // 初始内容立即可预览（preamble + template_body），不等待 350ms。
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; A-->B;')
        expect(previewText()).toContain('%%{init: {"theme":"dark"}}%%')
        expect(previewText()).toContain('A-->B')

        vi.useFakeTimers()
        fireEvent.change(textarea, { target: { value: 'graph TD; A-->C;' } })
        // 草稿即时，预览未动。
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; A-->C;')
        expect(previewText()).toContain('A-->B')
        act(() => { vi.advanceTimersByTime(349) })
        expect(previewText()).toContain('A-->B')
        act(() => { vi.advanceTimersByTime(1) })
        expect(previewText()).toContain('A-->C')

        // 参数改动进入同一 debounce 语义。
        fireEvent.click(screen.getByTestId('param-bump'))
        expect(previewText()).toContain('"theme":"dark"')
        act(() => { vi.advanceTimersByTime(350) })
        expect(previewText()).toContain('"theme":"forest"')

        // 卸载后 timer 清理，不再 set state（不应抛错/警告中断）。
        fireEvent.change(textarea, { target: { value: 'graph TD; A-->D;' } })
        unmount()
        act(() => { vi.advanceTimersByTime(1000) })
    })

    it('#2 选择 Codeset 只打开确认框；确认才 bind，取消/失败可重选', async () => {
        renderPage()
        await screen.findByDisplayValue('graph TD; A-->B;')

        const select = screen.getByLabelText('diagramSets.detail.addToCodeset') as HTMLSelectElement
        fireEvent.change(select, { target: { value: 'p1' } })
        // 选择绝不直接发 bind mutation。
        expect(mocks.bindDiagramSet).not.toHaveBeenCalled()
        // 确认框清楚显示目标 Codeset。
        const description = await screen.findByText(/bindConfirmDescription/)
        expect(description.textContent).toContain('Alpha Codeset')
        expect(description.textContent).toContain('Flow Diagram')

        // 取消：不发 bind，选择清空可重选。
        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.cancel' }))
        expect(mocks.bindDiagramSet).not.toHaveBeenCalled()
        expect(select.value).toBe('')

        // 确认：调用既有 bindDiagramSet 并成功 toast。
        fireEvent.change(select, { target: { value: 'p1' } })
        await screen.findByText(/bindConfirmDescription/)
        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.bindConfirm' }))
        await waitFor(() => expect(mocks.bindDiagramSet).toHaveBeenCalledTimes(1))
        expect(mocks.bindDiagramSet).toHaveBeenCalledWith('p1', 'ds-1')
        await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('diagramSets.detail.bindSuccess'))
    })

    it('#2 bind pending 期间确认键禁用，不会重复提交', async () => {
        let resolveBind: (value: unknown) => void = () => {}
        mocks.bindDiagramSet.mockImplementationOnce(() => new Promise((resolve) => { resolveBind = resolve }))
        renderPage()
        await screen.findByDisplayValue('graph TD; A-->B;')

        fireEvent.change(screen.getByLabelText('diagramSets.detail.addToCodeset'), { target: { value: 'p1' } })
        await screen.findByText(/bindConfirmDescription/)
        const confirmButton = screen.getByRole('button', { name: 'diagramSets.detail.bindConfirm' }) as HTMLButtonElement
        fireEvent.click(confirmButton)
        await waitFor(() => expect(confirmButton.disabled).toBe(true))
        fireEvent.click(confirmButton)
        expect(mocks.bindDiagramSet).toHaveBeenCalledTimes(1)
        resolveBind({})
        await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled())
    })

    it('#3 dirty 触发 beforeunload 保护与页内离开确认；取消留在草稿，确认才离开', async () => {
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')

        // 基线干净：beforeunload 不拦截。
        let evt = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(evt)
        expect(evt.defaultPrevented).toBe(false)

        fireEvent.change(textarea, { target: { value: 'graph TD; A-->C;' } })
        evt = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(evt)
        expect(evt.defaultPrevented).toBe(true)

        // 页内“返回图列表”先经 ConfirmDialog，取消留在草稿。
        fireEvent.click(screen.getByRole('link', { name: /backToList/ }))
        await screen.findByText('diagramSets.detail.leaveTitle')
        expect(mocks.push).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.cancel' }))
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; A-->C;')

        // 确认才离开。
        fireEvent.click(screen.getByRole('link', { name: /backToList/ }))
        await screen.findByText('diagramSets.detail.leaveTitle')
        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.leaveConfirm' }))
        expect(mocks.push).toHaveBeenCalledWith('/diagram-sets')
    })

    it('#3 存档成功把刚保存的 source/params 设为新基线（beforeunload 不再拦截）', async () => {
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')
        fireEvent.change(textarea, { target: { value: 'graph TD; A-->C;' } })

        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.saveCheckpoint' }))
        await screen.findByText('diagramSets.detail.saveDialogTitle')
        fireEvent.submit(screen.getByLabelText(/saveNameLabel/).closest('form')!)
        await waitFor(() => expect(mocks.createVersion).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.queryByText('diagramSets.detail.saveDialogTitle')).toBeNull())

        const evt = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(evt)
        expect(evt.defaultPrevented).toBe(false)
    })

    it('#4 恢复存档同时恢复源码与 theme_config.params 并 toast；未知 payload 安全回退 {}', async () => {
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')
        const restoreButtons = () => screen.getAllByRole('button', { name: 'diagramSets.detail.restore' })
        expect(restoreButtons()).toHaveLength(2)

        // fake clock 必须在触发 restore（创建 debounce timer）之前安装。
        vi.useFakeTimers()

        // 恢复旧存档：源码 + 参数一起回来。
        fireEvent.click(restoreButtons()[0])
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; X-->Y;')
        expect(mocks.toastSuccess).toHaveBeenCalledWith('diagramSets.detail.restoreSuccess')
        act(() => { vi.advanceTimersByTime(350) })
        expect(previewText()).toContain('%%{init: {"theme":"forest"}}%%')
        expect(previewText()).toContain('X-->Y')

        // 未知 theme_config 形状（array）→ 参数安全回退 {}，不抛错。
        fireEvent.click(restoreButtons()[1])
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; Z-->Z;')
        act(() => { vi.advanceTimersByTime(350) })
        expect(previewText()).toBe('graph TD; Z-->Z;')
        vi.useRealTimers()
    })

    it('#5 保存 dialog：载荷保持原语义，成功后关闭/reset', async () => {
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')
        fireEvent.change(textarea, { target: { value: 'graph TD; A-->C;' } })

        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.saveCheckpoint' }))
        await screen.findByText('diagramSets.detail.saveDialogTitle')
        const nameInput = screen.getByLabelText(/saveNameLabel/) as HTMLInputElement
        fireEvent.change(nameInput, { target: { value: 'My checkpoint' } })
        const submitButton = screen.getByRole('button', { name: 'diagramSets.detail.saveConfirm' }) as HTMLButtonElement
        // 提交按钮挂在 form 上（Enter 原生提交语义）；测试用确定性 submit 事件驱动。
        expect(submitButton.type).toBe('submit')
        fireEvent.submit(nameInput.closest('form')!)

        await waitFor(() => expect(mocks.createVersion).toHaveBeenCalledTimes(1))
        const [idArg, payload] = mocks.createVersion.mock.calls[0] as [string, any]
        expect(idArg).toBe('ds-1')
        expect(payload.title).toBe('My checkpoint')
        expect(payload.template_body).toContain('A-->C')
        expect(payload.template_body).toContain('%%{init')
        expect(payload.theme_config).toEqual({ params: { theme: { theme: 'dark' } } })
        expect(payload.is_default).toBe(true)
        // 成功后关闭/reset。
        await waitFor(() => expect(screen.queryByText('diagramSets.detail.saveDialogTitle')).toBeNull())
    })

    it('#5 保存错误在 dialog 内可见，名称与草稿保留可重试；pending 禁止重复提交', async () => {
        let rejectSave: (err: Error) => void = () => {}
        mocks.createVersion.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectSave = reject }))
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')
        fireEvent.change(textarea, { target: { value: 'graph TD; A-->C;' } })

        fireEvent.click(screen.getByRole('button', { name: 'diagramSets.detail.saveCheckpoint' }))
        await screen.findByText('diagramSets.detail.saveDialogTitle')
        const nameInput = screen.getByLabelText(/saveNameLabel/) as HTMLInputElement
        fireEvent.change(nameInput, { target: { value: 'Keep me' } })

        // 第一次提交：mutationFn 在微任务中执行，先等 mutation 实际进入 pending。
        const form = nameInput.closest('form')!
        fireEvent.submit(form)
        await waitFor(() => expect(mocks.createVersion).toHaveBeenCalledTimes(1))

        // pending 期间第二次提交被守卫拦截，不产生第二次调用。
        fireEvent.submit(form)
        expect(mocks.createVersion).toHaveBeenCalledTimes(1)

        // 失败：dialog 内 role=alert 可见，名称与草稿保留。
        rejectSave(new Error('boom'))
        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('boom')
        expect(screen.queryByText('diagramSets.detail.saveDialogTitle')).not.toBeNull()
        expect(nameInput.value).toBe('Keep me')
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; A-->C;')
    })

    it('#6 代码面消费 --code-bg/--code-fg token，textarea 有 i18n accessible name', async () => {
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')
        expect(textarea.getAttribute('aria-label')).toContain('Mermaid')
        expect(textarea.className).toContain('bg-[var(--code-bg)]')
        expect(textarea.className).toContain('text-[var(--code-fg)]')
        expect(textarea.className).not.toContain('#1e1e2e')
        expect(textarea.className).not.toContain('#cdd6f4')
        // 可编辑态。
        expect((textarea as HTMLTextAreaElement).readOnly).toBe(false)
    })

    it('#6 只读图集 textarea 为 readOnly 且 accessible name 不变', async () => {
        mocks.diagramGet.mockResolvedValue({ ...diagram, source_kind: 'builtin', can_edit: false })
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')
        expect((textarea as HTMLTextAreaElement).readOnly).toBe(true)
        expect(textarea.getAttribute('aria-label')).toContain('sourceEditorLabel')
    })

    it('#7 <lg 为可键盘操作的 tabs；lg+ 双栏并列且单份 GraphRenderer、草稿不丢', async () => {
        renderPage()
        const textarea = await screen.findByDisplayValue('graph TD; A-->B;')

        const tablist = screen.getByRole('tablist')
        expect(tablist.className).toContain('lg:hidden')
        const [sourceTab, previewTab] = screen.getAllByRole('tab')
        // 默认 Source。
        expect(sourceTab.getAttribute('aria-selected')).toBe('true')
        expect(previewTab.getAttribute('aria-selected')).toBe('false')
        expect(sourceTab.getAttribute('aria-controls')).toBe('diagram-set-panel-source')
        expect(previewTab.getAttribute('aria-controls')).toBe('diagram-set-panel-preview')
        expect(sourceTab.tabIndex).toBe(0)
        expect(previewTab.tabIndex).toBe(-1)

        const sourcePanel = document.getElementById('diagram-set-panel-source')!
        const previewPanel = document.getElementById('diagram-set-panel-preview')!
        expect(sourcePanel.getAttribute('aria-labelledby')).toBe('diagram-set-tab-source')
        // lg+ 双栏并列，不降级为 tab。
        expect(sourcePanel.className).toContain('lg:flex')
        expect(previewPanel.className).toContain('lg:flex')
        // 只有一份 GraphRenderer。
        expect(screen.getAllByTestId('graph-preview')).toHaveLength(1)

        // 点击切换：panel 显隐切换，textarea 保持挂载、值不丢。
        fireEvent.click(previewTab)
        expect(previewTab.getAttribute('aria-selected')).toBe('true')
        expect(sourcePanel.classList.contains('hidden')).toBe(true)
        expect(previewPanel.classList.contains('hidden')).toBe(false)
        expect((textarea as HTMLTextAreaElement).value).toBe('graph TD; A-->B;')
        expect(screen.getAllByTestId('graph-preview')).toHaveLength(1)

        // 键盘导航：ArrowRight 移到 Preview 并聚焦。
        fireEvent.click(sourceTab)
        fireEvent.keyDown(sourceTab, { key: 'ArrowRight' })
        expect(previewTab.getAttribute('aria-selected')).toBe('true')
        expect(document.activeElement).toBe(previewTab)
        fireEvent.keyDown(previewTab, { key: 'Home' })
        expect(sourceTab.getAttribute('aria-selected')).toBe('true')
        expect(document.activeElement).toBe(sourceTab)
    })
})
