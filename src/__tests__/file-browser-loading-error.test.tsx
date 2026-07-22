import type { ComponentProps } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FileBrowserSidebar } from '@/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar'
import { FileBrowserViewport } from '@/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport'
import FileBrowserPage from '@/app/(dashboard)/codesets/[id]/files/page'
import { useFileBrowserPage } from '@/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page'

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

// jsdom 无 ResizeObserver（react-resizable-panels 真实 Group 渲染路径需要）：补空实现。
if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

const labels: Record<string, string> = {
    'files.contentLoadError': 'Failed to load file content.',
    'files.contentLoadErrorDescription': 'The file content could not be loaded.',
    'files.loadingContent': 'Loading file content...',
    'files.loadingContentAriaLabel': 'Loading file content.',
    'files.loadingTree': 'Loading repository tree...',
    'files.loadingTreeAriaLabel': 'Loading repository tree.',
    'files.retry': 'Retry',
    'files.treeLoadError': 'Failed to load repository tree.',
    'files.treeLoadErrorDescription': 'The repository tree could not be loaded.',
}

const t = (key: string) => labels[key] ?? key

type SidebarProps = ComponentProps<typeof FileBrowserSidebar>
type ViewportProps = ComponentProps<typeof FileBrowserViewport>

function sidebarProps(overrides: Partial<SidebarProps> = {}): SidebarProps {
    return {
        t,
        locale: 'en',
        projectId: 'project-1',
        sidebarView: 'explorer',
        setSidebarView: vi.fn(),
        treeData: undefined,
        treeLoading: false,
        treeError: null,
        treeRefetch: vi.fn(),
        expanded: new Set<string>(),
        selectedPath: null,
        filter: '',
        setFilter: vi.fn(),
        graphFilterOn: false,
        setGraphFilterOn: vi.fn(),
        graphFilePaths: new Set<string>(),
        toggleExpand: vi.fn(),
        handleFileSelect: vi.fn(),
        handleFileDoubleClick: vi.fn(),
        handleGoToLine: vi.fn(),
        handleFindReferences: vi.fn(),
        handleSearchNavigate: vi.fn(),
        ...overrides,
    }
}

function viewportProps(overrides: Partial<ViewportProps> = {}): ViewportProps {
    return {
        t,
        locale: 'en',
        projectId: 'project-1',
        tabs: [],
        activeTabId: null,
        activeTab: undefined,
        handleTabActivate: vi.fn(),
        handleTabClose: vi.fn(),
        handleTabDoubleClick: vi.fn(),
        closeOtherTabs: vi.fn(),
        closeTabsToRight: vi.fn(),
        closeAllTabs: vi.fn(),
        reorderTabs: vi.fn(),
        selectedPath: null,
        viewMode: 'code',
        fileGraphLoading: false,
        fileGraphData: undefined,
        contentLoading: false,
        contentError: null,
        contentRefetch: vi.fn(),
        contentData: undefined,
        targetLine: null,
        targetColumn: null,
        declarationsData: undefined,
        onCursorChange: vi.fn(),
        onSelectionChange: vi.fn(),
        onGoToDefinition: vi.fn(),
        onFindReferences: vi.fn(),
        fileName: null,
        languageLabel: null,
        fileSize: null,
        totalLines: null,
        cursorLine: 1,
        cursorColumn: 1,
        showReferences: false,
        referencesTarget: null,
        clearReferences: vi.fn(),
        onOpenCommandPalette: vi.fn(),
        ...overrides,
    }
}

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

function expectMotionSafeOnly(root: HTMLElement) {
    const animated = Array.from(root.querySelectorAll('[class*="animate-pulse"]'))
    expect(animated.length).toBeGreaterThan(3)
    for (const element of animated) {
        expect(element.classList.contains('motion-safe:animate-pulse')).toBe(true)
        expect(element.classList.contains('animate-pulse')).toBe(false)
    }
}

afterEach(() => {
    cleanup()
    vi.clearAllMocks()
})

describe('file browser loading and error states', () => {
    it('renders the tree loading skeleton as an accessible sidebar-shaped status', () => {
        render(<FileBrowserSidebar {...sidebarProps({ treeLoading: true })} />)

        expect(screen.getByRole('button', { name: 'Files' })).toBeTruthy()
        expect(screen.queryByText('Loading repository tree...')).toBeNull()

        const status = screen.getByTestId('file-browser-tree-loading')
        expect(status.getAttribute('role')).toBe('status')
        expect(status.getAttribute('aria-busy')).toBe('true')
        expect(status.getAttribute('aria-label')).toBe('Loading repository tree.')
        expectMotionSafeOnly(status)
    })

    it('renders the content loading skeleton inside the existing viewport frame', () => {
        render(<FileBrowserViewport {...viewportProps({ selectedPath: 'src/app.ts', contentLoading: true })} />)

        expect(screen.getByTestId('tab-bar')).toBeTruthy()
        expect(screen.getByTestId('breadcrumb-nav')).toBeTruthy()
        expect(screen.queryByText('Loading file content...')).toBeNull()

        const status = screen.getByTestId('file-browser-content-loading')
        expect(status.getAttribute('role')).toBe('status')
        expect(status.getAttribute('aria-busy')).toBe('true')
        expect(status.getAttribute('aria-label')).toBe('Loading file content.')
        expectMotionSafeOnly(status)
    })

    it('uses ErrorState with retry for tree load failures', () => {
        const treeRefetch = vi.fn()
        render(<FileBrowserSidebar {...sidebarProps({ treeError: new Error('tree boom'), treeRefetch })} />)

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('Failed to load repository tree.')
        expect(alert.textContent).toContain('The repository tree could not be loaded.')

        fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
        expect(treeRefetch).toHaveBeenCalledTimes(1)
    })

    it('uses ErrorState with retry for content load failures', () => {
        const contentRefetch = vi.fn()
        render(<FileBrowserViewport {...viewportProps({ selectedPath: 'src/app.ts', contentError: new Error('content boom'), contentRefetch })} />)

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('Failed to load file content.')
        expect(alert.textContent).toContain('The file content could not be loaded.')

        fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
        expect(contentRefetch).toHaveBeenCalledTimes(1)
    })

    it('passes retry callbacks from the page hook into the sidebar and viewport', () => {
        const treeRefetch = vi.fn()
        const contentRefetch = vi.fn()
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({
            selectedPath: 'src/app.ts',
            treeError: new Error('tree boom'),
            treeRefetch,
            contentError: new Error('content boom'),
            contentRefetch,
        }))

        render(<FileBrowserPage />)

        const alerts = screen.getAllByRole('alert')
        expect(alerts).toHaveLength(2)

        fireEvent.click(within(alerts[0]).getByRole('button', { name: 'Retry' }))
        fireEvent.click(within(alerts[1]).getByRole('button', { name: 'Retry' }))

        expect(treeRefetch).toHaveBeenCalledTimes(1)
        expect(contentRefetch).toHaveBeenCalledTimes(1)
    })

    it('renders the desktop layout with the real v4 Group/Panel/Separator primitives', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: true }))

        const { container } = render(<FileBrowserPage />)

        // v4：id prop 落在 data-testid 上，data-panel/data-group 为存在性标记。
        expect(container.querySelector('[data-group]')).not.toBeNull()
        expect(screen.getByTestId('files-sidebar').hasAttribute('data-panel')).toBe(true)
        expect(screen.getByTestId('files-viewport').hasAttribute('data-panel')).toBe(true)

        const separator = screen.getByRole('separator')
        expect(separator.getAttribute('aria-label')).toBe('Resize file sidebar')
        expect(separator.getAttribute('title')).toBe('Resize file sidebar')
        expect(separator.getAttribute('tabindex')).toBe('0')
    })

    it('hides the desktop sidebar panel and separator when sidebarVisible is false', () => {
        vi.mocked(useFileBrowserPage).mockReturnValue(pageState({ sidebarVisible: false }))

        render(<FileBrowserPage />)

        expect(screen.queryByTestId('files-sidebar')).toBeNull()
        expect(screen.queryByRole('separator')).toBeNull()
        expect(screen.getByTestId('files-viewport')).not.toBeNull()
    })
})
