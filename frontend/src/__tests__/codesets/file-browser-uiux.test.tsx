import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Layout } from 'react-resizable-panels'
import FileBrowserPage from '@/app/(dashboard)/codesets/[id]/files/page'
import { useFileBrowserPage } from '@/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page'
import { FILE_BROWSER_THEME_VARS } from '@/components/file-browser/constants'
import { FilesTopbarControls } from '@/components/codeset-workspace/FilesTopbarControls'
import { useFilesTopbarControlsStore } from '@/stores/useFilesTopbarControlsStore'

// ─── 共享 mock 状态（hoisted）─────────────────────────────────────────────

const h = vi.hoisted(() => ({
    groupCalls: [] as Array<Record<string, unknown>>,
    panelCalls: new Map<string, Record<string, unknown>>(),
    immersiveState: { immersive: false },
    toggleImmersive: vi.fn(),
}))

// 视图层 Group/Panel/Separator 以忠实于 v4 DOM 契约的桩替换（捕获 props 以断言约束与回调），
// useDefaultLayout 保持真实实现——持久化读写路径走库的真实 localStorage 逻辑。
vi.mock('react-resizable-panels', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react-resizable-panels')>()

    type StubProps = { id?: string | number; children?: React.ReactNode } & Record<string, unknown>

    function StubGroup(props: StubProps) {
        h.groupCalls.push(props)
        return <div data-group data-testid={String(props.id)}>{props.children}</div>
    }
    function StubPanel(props: StubProps) {
        h.panelCalls.set(String(props.id), props)
        return <div data-panel data-testid={String(props.id)}>{props.children}</div>
    }
    function StubSeparator(props: StubProps) {
        return (
            <div
                role="separator"
                aria-label={props['aria-label'] as string}
                title={props.title as string}
                tabIndex={0}
            />
        )
    }

    return { ...actual, Group: StubGroup, Panel: StubPanel, Separator: StubSeparator }
})

vi.mock('@/components/file-browser', () => ({
    FileTree: () => <div data-testid="file-tree" />,
    SymbolOutline: () => <div data-testid="symbol-outline" />,
    SearchPanel: () => <div data-testid="search-panel" />,
    TabBar: () => <div data-testid="tab-bar" />,
    BreadcrumbNav: () => <div data-testid="breadcrumb-nav" />,
    AnalysisView: () => <div data-testid="analysis-view" />,
    CodeMirrorViewer: () => <div data-testid="codemirror-viewer" />,
    ReferencesPanel: () => <div data-testid="references-panel" />,
    CommandPalette: () => null,
    FILE_BROWSER_THEME_VARS: {},
    humanizeBytes: (size: number) => `${size} B`,
}))

vi.mock('@/components/codeset-workspace/CodesetRightRail', () => ({
    CodesetRightRail: () => null,
}))

vi.mock('@/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page', () => ({
    useFileBrowserPage: vi.fn(),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => key,
    }),
}))

vi.mock('@/components/layout/immersive-mode', () => ({
    useImmersive: () => ({
        immersive: h.immersiveState.immersive,
        toggleImmersive: h.toggleImmersive,
        setImmersive: vi.fn(),
    }),
}))

// ─── 页面状态工厂（与 file-browser-loading-error.test.tsx 同风格）───────────

const t = (key: string) => key

function pageState(overrides: Partial<ReturnType<typeof useFileBrowserPage>> = {}) {
    return {
        t,
        locale: 'en',
        immersive: false,
        toggleImmersive: vi.fn(),
        projectId: 'project-1',
        tabs: [],
        activeTabId: null,
        sidebarVisible: true,
        sidebarView: 'explorer',
        viewMode: 'code',
        commandPaletteOpen: false,
        quickOpenOpen: false,
        cursorLine: 1,
        cursorColumn: 1,
        referencesTarget: null,
        showReferences: false,
        closeOtherTabs: vi.fn(),
        closeTabsToRight: vi.fn(),
        closeAllTabs: vi.fn(),
        reorderTabs: vi.fn(),
        setSidebarView: vi.fn(),
        setCommandPaletteOpen: vi.fn(),
        setQuickOpenOpen: vi.fn(),
        clearReferences: vi.fn(),
        expanded: new Set<string>(),
        filter: '',
        setFilter: vi.fn(),
        graphFilterOn: false,
        setGraphFilterOn: vi.fn(),
        rightRail: null,
        setRightRail: vi.fn(),
        codeSelection: null,
        setCodeSelection: vi.fn(),
        selectedPath: null,
        targetLine: null,
        targetColumn: null,
        treeData: undefined,
        treeLoading: false,
        treeError: null,
        treeRefetch: vi.fn(),
        contentData: undefined,
        contentLoading: false,
        contentError: null,
        contentRefetch: vi.fn(),
        declarationsData: undefined,
        fileGraphData: undefined,
        fileGraphLoading: false,
        graphFilePaths: new Set<string>(),
        toggleExpand: vi.fn(),
        handleFileSelect: vi.fn(),
        handleFileDoubleClick: vi.fn(),
        handleTabActivate: vi.fn(),
        handleTabClose: vi.fn(),
        handleTabDoubleClick: vi.fn(),
        handleCursorChange: vi.fn(),
        handleGoToLine: vi.fn(),
        handleGoToDefinition: vi.fn(),
        handleSearchNavigate: vi.fn(),
        handleFindReferences: vi.fn(),
        handleQuickOpenSelect: vi.fn(),
        updateModeParam: vi.fn(),
        commands: [],
        activeTab: undefined,
        fileName: null,
        fileExtension: null,
        totalLines: null,
        languageLabel: null,
        fileSize: null,
        ...overrides,
    } as ReturnType<typeof useFileBrowserPage>
}

function latestGroupProps() {
    return h.groupCalls[h.groupCalls.length - 1] as {
        id?: string
        orientation?: string
        defaultLayout?: Layout
        onLayoutChanged?: (layout: Layout) => void
    }
}

// App Router page 不导出普通常量；测试以页面实际使用的契约字面值为准，
// 通过捕获到的真实 Group/Panel props 与真实 useDefaultLayout 存储键验证。
const EXPECTED_LAYOUT_GROUP_ID = 'cs:files:page-layout:v1'
const LAYOUT_STORAGE_KEY = `react-resizable-panels:${EXPECTED_LAYOUT_GROUP_ID}`

function seedTopbarControls() {
    act(() => {
        useFilesTopbarControlsStore.getState().setControls({
            visible: true,
            selectedPath: 'src/app.ts',
            sidebarVisible: true,
            viewMode: 'code',
            notesOpen: false,
            toggleSidebar: vi.fn(),
            setMode: vi.fn(),
            toggleNotes: vi.fn(),
        })
    })
}

afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    window.localStorage.clear()
    h.groupCalls.length = 0
    h.panelCalls.clear()
    h.immersiveState.immersive = false
    useFilesTopbarControlsStore.getState().reset()
})

// ─── #2 桌面可调侧栏 ──────────────────────────────────────────────────────

describe('desktop resizable sidebar', () => {
    it('wires the sidebar Panel with 200–420px constraints and a 260px default', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: true }))
        render(<FileBrowserPage />)

        const sidebarPanel = h.panelCalls.get('files-sidebar')
        expect(sidebarPanel).toBeTruthy()
        expect(sidebarPanel?.minSize).toBe(200)
        expect(sidebarPanel?.maxSize).toBe(420)
        expect(sidebarPanel?.defaultSize).toBe(260)
        expect(h.panelCalls.get('files-viewport')).toBeTruthy()

        const separator = screen.getByRole('separator')
        expect(separator.getAttribute('aria-label')).toBe('Resize file sidebar')
        expect(separator.getAttribute('title')).toBe('Resize file sidebar')
    })

    it('passes the real useDefaultLayout defaultLayout/onLayoutChanged into the Group', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: true }))
        render(<FileBrowserPage />)

        const group = latestGroupProps()
        expect(group.id).toBe(EXPECTED_LAYOUT_GROUP_ID)
        expect(group.orientation).toBe('horizontal')
        expect(typeof group.onLayoutChanged).toBe('function')
        // 首次渲染无持久化布局
        expect(group.defaultLayout).toBeUndefined()
    })

    it('persists layout through the real useDefaultLayout storage path on layout change', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: true }))
        render(<FileBrowserPage />)

        const layout: Layout = { 'files-sidebar': 30, 'files-viewport': 70 }
        act(() => latestGroupProps().onLayoutChanged?.(layout))

        expect(window.localStorage.getItem(LAYOUT_STORAGE_KEY)).toBe(JSON.stringify(layout))
    })

    it('restores a persisted layout as the Group defaultLayout on the next render', () => {
        const saved: Layout = { 'files-sidebar': 25, 'files-viewport': 75 }
        window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(saved))

        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: true }))
        render(<FileBrowserPage />)

        expect(latestGroupProps().defaultLayout).toEqual(saved)
    })

    it('does not write a viewport-only layout back while the sidebar is hidden', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: false }))
        render(<FileBrowserPage />)

        expect(h.panelCalls.get('files-sidebar')).toBeUndefined()
        act(() => latestGroupProps().onLayoutChanged?.({ 'files-viewport': 100 }))

        expect(window.localStorage.getItem(LAYOUT_STORAGE_KEY)).toBeNull()
    })
})

// ─── #3 移动抽屉桥接 ──────────────────────────────────────────────────────

describe('mobile sidebar drawer bridge', () => {
    it('topbar exposes a mobile-only entry that opens the bridge state', () => {
        seedTopbarControls()
        render(<FilesTopbarControls />)

        const entry = screen.getByRole('button', { name: 'Open file sidebar' })
        expect(entry.className).toContain('md:hidden')
        expect(entry.getAttribute('aria-expanded')).toBe('false')
        expect(useFilesTopbarControlsStore.getState().mobileSidebarOpen).toBe(false)

        fireEvent.click(entry)

        expect(useFilesTopbarControlsStore.getState().mobileSidebarOpen).toBe(true)
        expect(screen.getByRole('button', { name: 'Open file sidebar' }).getAttribute('aria-expanded')).toBe('true')
    })

    it('keeps the desktop sidebar toggle hidden on mobile viewports', () => {
        seedTopbarControls()
        render(<FilesTopbarControls />)

        const desktopToggle = screen.getByRole('button', { name: 'Hide sidebar' })
        expect(desktopToggle.className).toContain('hidden')
        expect(desktopToggle.className).toContain('md:inline-flex')
    })

    it('opens the left ResponsivePaneDrawer with the same sidebar content and resets on close', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState())
        render(<FileBrowserPage />)

        expect(screen.queryByRole('dialog')).toBeNull()

        act(() => useFilesTopbarControlsStore.getState().setMobileSidebarOpen(true))

        const dialog = screen.getByRole('dialog')
        expect(dialog.className).toContain('left-0')
        // 与桌面 Panel 同一份 FileBrowserSidebar 内容
        expect(within(dialog).getByTestId('file-tree')).toBeTruthy()

        // 抽屉的关闭回调（ESC → onOpenChange(false)）复位桥接状态
        fireEvent.keyDown(dialog, { key: 'Escape' })
        expect(useFilesTopbarControlsStore.getState().mobileSidebarOpen).toBe(false)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('store reset() also resets the mobile bridge (route-leave semantics)', () => {
        act(() => useFilesTopbarControlsStore.getState().setMobileSidebarOpen(true))
        expect(useFilesTopbarControlsStore.getState().mobileSidebarOpen).toBe(true)

        act(() => useFilesTopbarControlsStore.getState().reset())
        expect(useFilesTopbarControlsStore.getState().mobileSidebarOpen).toBe(false)
    })
})

// ─── #4 沉浸模式 ──────────────────────────────────────────────────────────

describe('immersive mode controls', () => {
    it('immersive topbar button carries a dynamic aria-pressed and localized name', () => {
        seedTopbarControls()
        const { rerender } = render(<FilesTopbarControls />)

        const enter = screen.getByRole('button', { name: 'Immersive mode' })
        expect(enter.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(enter)
        expect(h.toggleImmersive).toHaveBeenCalledTimes(1)

        h.immersiveState.immersive = true
        rerender(<FilesTopbarControls />)

        const exit = screen.getByRole('button', { name: 'Exit immersive mode' })
        expect(exit.getAttribute('aria-pressed')).toBe('true')
    })

    it('page does not render the old floating exit button', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ immersive: true }))
        const { container } = render(<FileBrowserPage />)

        expect(container.querySelector('button.absolute')).toBeNull()
        expect(screen.queryByRole('button', { name: 'Exit immersive mode' })).toBeNull()
    })

    it('Escape closes an open command palette first and does not reach the immersive exit', () => {
        const setCommandPaletteOpen = vi.fn()
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({
            immersive: true,
            commandPaletteOpen: true,
            setCommandPaletteOpen,
        }))
        render(<FileBrowserPage />)

        // 站在 ImmersiveProvider 全局 Esc 监听的位置（window 冒泡阶段）
        const providerExit = vi.fn()
        window.addEventListener('keydown', providerExit)
        fireEvent.keyDown(document.body, { key: 'Escape' })
        window.removeEventListener('keydown', providerExit)

        expect(setCommandPaletteOpen).toHaveBeenCalledWith(false)
        expect(providerExit).not.toHaveBeenCalled()
    })

    it('Escape closes an open quick open first and does not reach the immersive exit', () => {
        const setQuickOpenOpen = vi.fn()
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({
            immersive: true,
            quickOpenOpen: true,
            setQuickOpenOpen,
        }))
        render(<FileBrowserPage />)

        const providerExit = vi.fn()
        window.addEventListener('keydown', providerExit)
        fireEvent.keyDown(document.body, { key: 'Escape' })
        window.removeEventListener('keydown', providerExit)

        expect(setQuickOpenOpen).toHaveBeenCalledWith(false)
        expect(providerExit).not.toHaveBeenCalled()
    })

    it('Escape falls through to the immersive exit when neither palette is open', () => {
        const setCommandPaletteOpen = vi.fn()
        const setQuickOpenOpen = vi.fn()
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({
            immersive: true,
            setCommandPaletteOpen,
            setQuickOpenOpen,
        }))
        render(<FileBrowserPage />)

        const providerExit = vi.fn()
        window.addEventListener('keydown', providerExit)
        fireEvent.keyDown(document.body, { key: 'Escape' })
        window.removeEventListener('keydown', providerExit)

        expect(providerExit).toHaveBeenCalledTimes(1)
        expect(setCommandPaletteOpen).not.toHaveBeenCalled()
        expect(setQuickOpenOpen).not.toHaveBeenCalled()
    })
})

// ─── #7 空态可发现性 ──────────────────────────────────────────────────────

describe('empty state discoverability', () => {
    it('hides the decorative icon from assistive tech and keeps shortcut teaching', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ selectedPath: null }))
        render(<FileBrowserPage />)

        const hint = screen.getByText('files.pickFile')
        const emptyState = hint.parentElement as HTMLElement
        const icon = emptyState.querySelector('svg')
        expect(icon).not.toBeNull()
        expect(icon!.getAttribute('aria-hidden')).toBe('true')

        expect(emptyState.textContent).toContain('Ctrl+P')
        expect(emptyState.textContent).toContain('Ctrl+Shift+P')
    })

    it('offers a clickable command palette entry that calls the real setter', () => {
        const setCommandPaletteOpen = vi.fn()
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ selectedPath: null, setCommandPaletteOpen }))
        render(<FileBrowserPage />)

        fireEvent.click(screen.getByRole('button', { name: 'Open Command Palette' }))
        expect(setCommandPaletteOpen).toHaveBeenCalledWith(true)
    })
})

// ─── #8 页面局部主题映射 ──────────────────────────────────────────────────

describe('page-local theme mapping', () => {
    it('maps --fb-* neutrals to shadcn tokens on the page root element', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState())
        const { container } = render(<FileBrowserPage />)

        const root = container.firstElementChild as HTMLElement
        expect(root.style.getPropertyValue('--fb-bg')).toBe('hsl(var(--background))')
        expect(root.style.getPropertyValue('--fb-bg-secondary')).toBe('hsl(var(--muted))')
        expect(root.style.getPropertyValue('--fb-border')).toBe('hsl(var(--border))')
        expect(root.style.getPropertyValue('--fb-text')).toBe('hsl(var(--foreground))')
        expect(root.style.getPropertyValue('--fb-text-muted')).toBe('hsl(var(--muted-foreground))')
    })

    it('does not touch the shared FILE_BROWSER_THEME_VARS (Profile reader regression guard)', () => {
        expect(FILE_BROWSER_THEME_VARS['--fb-bg']).toBe('#ffffff')
        expect(FILE_BROWSER_THEME_VARS['--fb-text-muted']).toBe('#6b7280')
        expect(FILE_BROWSER_THEME_VARS['--fb-border']).toBe('#f3f4f6')
    })
})
