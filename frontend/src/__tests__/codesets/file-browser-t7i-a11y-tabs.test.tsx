import * as React from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * T7-I（P09 #5/#6）文件浏览器：树 a11y/键盘、标签现场保持、只读 CodeMirror 无 history、
 * `?` 快捷键帮助。全程 deterministic mock：无真实后端/网络/浏览器/端口。
 *
 *  - react-virtuoso：stub 成全量渲染，捕获 props 以断言虚拟化保护参数；
 *  - @codemirror/*：stub 成标记物，捕获 EditorState.create 的扩展配置与 EditorView 实例；
 *  - useFileBrowserPage 用真实实现（renderHook + 真实 zustand store），外部依赖全 mock。
 */

const h = vi.hoisted(() => ({
    virtuosoProps: null as Record<string, unknown> | null,
    searchParams: new URLSearchParams('path=a.ts'),
    locale: 'en',
    editorStateCreateCalls: [] as unknown[],
    editorViews: [] as Array<{
        state: any
        scrollDOM: HTMLElement
        dispatched: unknown[]
    }>,
}))

// ─── react-virtuoso：确定性全量渲染 ─────────────────────────────────────────

vi.mock('react-virtuoso', async () => {
    const React = await import('react')
    const Virtuoso = React.forwardRef(function MockVirtuoso(props: any, _ref: any) {
        h.virtuosoProps = props
        return React.createElement(
            'div',
            { 'data-testid': 'virtuoso', style: props.style },
            (props.data as any[]).map((item, index) =>
                React.createElement(React.Fragment, { key: item.node.path }, props.itemContent(index, item))),
        )
    })
    return { Virtuoso }
})

// ─── CodeMirror：标记物 stub，捕获配置 ──────────────────────────────────────

vi.mock('@codemirror/state', () => ({
    Compartment: class {
        of(ext: unknown) { return ext }
        reconfigure(ext: unknown) { return ext }
    },
    EditorState: {
        readOnly: { of: (v: unknown) => ({ readOnly: v }) },
        create: (cfg: unknown) => {
            h.editorStateCreateCalls.push(cfg)
            return {
                cfg,
                doc: '',
                selection: { main: { anchor: 0, head: 0, empty: true, from: 0, to: 0 } },
            }
        },
    },
}))

vi.mock('@codemirror/view', () => {
    class MockEditorView {
        static editable = { of: (v: unknown) => ({ editable: v }) }
        static lineWrapping = 'lineWrapping'
        static updateListener = { of: (fn: unknown) => ({ updateListener: fn }) }
        static scrollIntoView = () => 'scrollIntoViewEffect'
        dom = document.createElement('div')
        scrollDOM = document.createElement('div')
        state: any
        dispatched: unknown[] = []
        constructor(opts: any) {
            this.state = opts.state
            opts.parent?.appendChild(this.dom)
            // jsdom 的 scrollTop 行为依版本不同；固化为普通自有属性保证断言确定。
            Object.defineProperty(this.scrollDOM, 'scrollTop', { value: 0, writable: true, configurable: true })
            h.editorViews.push(this as never)
        }
        dispatch(tr: unknown) { this.dispatched.push(tr) }
        focus() {}
        destroy() {}
    }
    return {
        EditorView: MockEditorView,
        drawSelection: () => 'drawSelection',
        highlightActiveLine: () => 'highlightActiveLine',
        highlightActiveLineGutter: () => 'highlightActiveLineGutter',
        keymap: { of: (bindings: unknown) => ({ __keymap: bindings }) },
        lineNumbers: () => 'lineNumbers',
    }
})

vi.mock('@codemirror/commands', () => ({
    defaultKeymap: [{ key: 'default-marker' }],
    // 只读 viewer 不得再引用这两个；若被重新引入，下面的断言会抓到。
    history: vi.fn(() => 'HISTORY_EXTENSION'),
    historyKeymap: [{ key: 'history-marker' }],
}))

vi.mock('@codemirror/language', () => ({
    bracketMatching: () => 'bracketMatching',
    HighlightStyle: { define: () => 'highlightStyle' },
    indentOnInput: () => 'indentOnInput',
    syntaxHighlighting: () => 'syntaxHighlighting',
    StreamLanguage: { define: () => 'streamLanguage' },
}))

vi.mock('@codemirror/search', () => ({
    highlightSelectionMatches: () => 'highlightSelectionMatches',
    searchKeymap: [{ key: 'search-marker' }],
}))

vi.mock('@lezer/highlight', () => ({
    tags: new Proxy({}, { get: () => { const f: any = () => f; return f } }),
}))

vi.mock('@codemirror/lang-javascript', () => ({ javascript: () => 'lang' }))
vi.mock('@codemirror/lang-python', () => ({ python: () => 'lang' }))
vi.mock('@codemirror/lang-java', () => ({ java: () => 'lang' }))
vi.mock('@codemirror/lang-rust', () => ({ rust: () => 'lang' }))
vi.mock('@codemirror/lang-cpp', () => ({ cpp: () => 'lang' }))
vi.mock('@codemirror/lang-json', () => ({ json: () => 'lang' }))
vi.mock('@codemirror/lang-markdown', () => ({ markdown: () => 'lang' }))
vi.mock('@codemirror/lang-yaml', () => ({ yaml: () => 'lang' }))
vi.mock('@codemirror/lang-html', () => ({ html: () => 'lang' }))
vi.mock('@codemirror/lang-css', () => ({ css: () => 'lang' }))
vi.mock('@codemirror/lang-xml', () => ({ xml: () => 'lang' }))
vi.mock('@codemirror/lang-sql', () => ({ sql: () => 'lang' }))
vi.mock('@codemirror/lang-php', () => ({ php: () => 'lang' }))
vi.mock('@codemirror/legacy-modes/mode/go', () => ({ go: {} }))
vi.mock('@codemirror/legacy-modes/mode/shell', () => ({ shell: {} }))
vi.mock('@codemirror/legacy-modes/mode/toml', () => ({ toml: {} }))
vi.mock('@codemirror/legacy-modes/mode/dockerfile', () => ({ dockerFile: {} }))
vi.mock('@codemirror/legacy-modes/mode/properties', () => ({ properties: {} }))

// ─── 页面/Hook 外部依赖 ─────────────────────────────────────────────────────

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'project-1' }),
    useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => h.searchParams,
}))

vi.mock('@tanstack/react-query', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@tanstack/react-query')>()),
    useQuery: () => ({ data: undefined, isLoading: false, error: null, refetch: vi.fn() }),
}))

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    api: {},
    fetchCsResponse: vi.fn(),
}))

vi.mock('@/lib/i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: h.locale }),
}))

vi.mock('@/components/layout/immersive-mode', () => ({
    useImmersive: () => ({ immersive: false, toggleImmersive: vi.fn(), setImmersive: vi.fn() }),
}))

vi.mock('@/components/codeset-workspace/CodesetRightRail', () => ({
    CodesetRightRail: () => null,
}))

vi.mock('@/stores/useCodyPageContextStore', () => ({
    useCodyPageContextStore: (selector: (s: unknown) => unknown) =>
        selector({ setExtraResources: vi.fn() }),
}))

// jsdom 无 ResizeObserver（react-resizable-panels 真实 Group 渲染路径需要）：补空实现。
if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

import { FileTree } from '@/components/file-browser/file-tree'
import { CodeMirrorViewer } from '@/components/file-browser/codemirror-viewer'
import { useFileBrowserStore } from '@/components/file-browser/use-file-browser-store'
import { useFileBrowserPage } from '@/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page'
import FileBrowserPage from '@/app/(dashboard)/codesets/[id]/files/page'
import { useFilesTopbarControlsStore } from '@/stores/useFilesTopbarControlsStore'
import type { FileNode } from '@/lib/api'

// ─── FileTree 测试夹具 ──────────────────────────────────────────────────────

const TREE_ROOT = {
    name: 'root',
    path: '',
    type: 'dir',
    children: [
        {
            name: 'src',
            path: 'src',
            type: 'dir',
            children: [
                { name: 'app.ts', path: 'src/app.ts', type: 'file' },
                { name: 'lib.ts', path: 'src/lib.ts', type: 'file' },
            ],
        },
        { name: 'README.md', path: 'README.md', type: 'file' },
    ],
} as unknown as FileNode

function TreeHarness({
    onSelectFile = vi.fn(),
    onToggleExpandSpy,
    initialExpanded,
    selectedPath = null,
}: {
    onSelectFile?: (path: string, name: string) => void
    onToggleExpandSpy?: (path: string) => void
    initialExpanded?: Set<string>
    selectedPath?: string | null
}) {
    const [expanded, setExpanded] = React.useState<Set<string>>(() => initialExpanded ?? new Set())
    const [filter, setFilter] = React.useState('')
    return (
        <FileTree
            root={TREE_ROOT}
            expanded={expanded}
            selectedPath={selectedPath}
            filter={filter}
            graphFilterOn={false}
            graphFilePaths={new Set()}
            totalFiles={3}
            totalDirs={1}
            locale="en"
            onFilterChange={setFilter}
            onGraphFilterChange={() => {}}
            onToggleExpand={(path) => {
                onToggleExpandSpy?.(path)
                setExpanded((prev) => {
                    const next = new Set(prev)
                    if (next.has(path)) next.delete(path)
                    else next.add(path)
                    return next
                })
            }}
            onSelectFile={onSelectFile}
            onDoubleClickFile={() => {}}
        />
    )
}

function treeEl(): HTMLElement {
    return screen.getByRole('tree', { name: 'File tree' })
}

function item(path: string): HTMLElement {
    const el = document.querySelector<HTMLElement>(`[role="treeitem"][data-path="${path}"]`)
    if (!el) throw new Error(`treeitem ${path} 不在 DOM 中`)
    return el
}

function tabStops(): HTMLElement[] {
    return screen.getAllByRole('treeitem').filter((el) => el.tabIndex === 0)
}

beforeEach(() => {
    h.virtuosoProps = null
    h.locale = 'en'
    h.searchParams = new URLSearchParams('path=a.ts')
    h.editorStateCreateCalls.length = 0
    h.editorViews.length = 0
    useFileBrowserStore.setState({ tabs: [], activeTabId: null, previewTabId: null })
})

afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    useFileBrowserStore.setState({ tabs: [], activeTabId: null, previewTabId: null })
    useFilesTopbarControlsStore.getState().reset()
})

// ─── P09 #5 树语义 ──────────────────────────────────────────────────────────

describe('P09 #5 树 ARIA 语义', () => {
    it('role=tree 有可访问名称；treeitem 具备 level/selected/expanded/posinset/setsize', () => {
        render(<TreeHarness initialExpanded={new Set(['src'])} selectedPath="src/lib.ts" />)

        expect(treeEl()).toBeTruthy()
        const src = item('src')
        expect(src.getAttribute('aria-level')).toBe('1')
        expect(src.getAttribute('aria-expanded')).toBe('true')
        expect(src.getAttribute('aria-posinset')).toBe('1')
        expect(src.getAttribute('aria-setsize')).toBe('2')
        expect(src.getAttribute('aria-selected')).toBe('false')

        const app = item('src/app.ts')
        expect(app.getAttribute('aria-level')).toBe('2')
        expect(app.getAttribute('aria-posinset')).toBe('1')
        expect(app.getAttribute('aria-setsize')).toBe('2')
        // 仅目录有 aria-expanded
        expect(app.hasAttribute('aria-expanded')).toBe(false)

        expect(item('src/lib.ts').getAttribute('aria-selected')).toBe('true')
        expect(item('README.md').getAttribute('aria-level')).toBe('1')
        expect(item('README.md').getAttribute('aria-posinset')).toBe('2')
        expect(item('README.md').getAttribute('aria-setsize')).toBe('2')
    })

    it('roving tabindex：可见节点中恰有一个 tab stop，初始优先已选文件，否则首个可见节点', () => {
        const { unmount } = render(<TreeHarness initialExpanded={new Set(['src'])} selectedPath="src/lib.ts" />)
        expect(tabStops()).toHaveLength(1)
        expect(item('src/lib.ts').tabIndex).toBe(0)
        unmount()

        render(<TreeHarness />)
        expect(tabStops()).toHaveLength(1)
        expect(item('src').tabIndex).toBe(0)
        expect(item('README.md').tabIndex).toBe(-1)
    })

    it('虚拟化保护：increaseViewportBy 与 rangeChanged 已接入', () => {
        render(<TreeHarness />)
        expect(h.virtuosoProps?.increaseViewportBy).toEqual({ top: 320, bottom: 320 })
        expect(typeof h.virtuosoProps?.rangeChanged).toBe('function')
    })
})

describe('P09 #5 树键盘导航', () => {
    it('↑/↓/→/←/Home/End/Enter/Space 完整路径，DOM 焦点真实落位', () => {
        const onSelectFile = vi.fn()
        render(<TreeHarness onSelectFile={onSelectFile} />)
        const tree = treeEl()

        // ↓ 移动并钳制在末尾
        fireEvent.keyDown(tree, { key: 'ArrowDown' })
        expect(document.activeElement).toBe(item('README.md'))
        fireEvent.keyDown(tree, { key: 'ArrowDown' })
        expect(document.activeElement).toBe(item('README.md'))

        // ↑ 返回
        fireEvent.keyDown(tree, { key: 'ArrowUp' })
        expect(document.activeElement).toBe(item('src'))

        // → 展开目录，焦点留在目录行
        fireEvent.keyDown(tree, { key: 'ArrowRight' })
        expect(item('src').getAttribute('aria-expanded')).toBe('true')
        expect(document.activeElement).toBe(item('src'))

        // 已展开 → 进入第一个子项
        fireEvent.keyDown(tree, { key: 'ArrowRight' })
        expect(document.activeElement).toBe(item('src/app.ts'))

        // ← 回父项
        fireEvent.keyDown(tree, { key: 'ArrowLeft' })
        expect(document.activeElement).toBe(item('src'))

        // 已展开目录 ← 收起
        fireEvent.keyDown(tree, { key: 'ArrowLeft' })
        expect(item('src').getAttribute('aria-expanded')).toBe('false')

        // End / Home 跳首尾
        fireEvent.keyDown(tree, { key: 'End' })
        expect(document.activeElement).toBe(item('README.md'))
        fireEvent.keyDown(tree, { key: 'Home' })
        expect(document.activeElement).toBe(item('src'))

        // Space 切换目录展开
        fireEvent.keyDown(tree, { key: ' ' })
        expect(item('src').getAttribute('aria-expanded')).toBe('true')

        // Enter 选择文件
        fireEvent.keyDown(tree, { key: 'ArrowDown' })
        expect(document.activeElement).toBe(item('src/app.ts'))
        fireEvent.keyDown(tree, { key: 'Enter' })
        expect(onSelectFile).toHaveBeenCalledWith('src/app.ts', 'app.ts')

        // 全程 roving tabindex 唯一
        expect(tabStops()).toHaveLength(1)
    })

    it('指针按下另一行即同步 roving tabindex，后续键盘从该行继续', () => {
        render(<TreeHarness initialExpanded={new Set(['src'])} selectedPath="src/app.ts" />)

        // 初始 roving 落在已选文件行
        expect(item('src/app.ts').tabIndex).toBe(0)
        expect(item('src/lib.ts').tabIndex).toBe(-1)

        // 指针按下另一可见行：该行成为唯一 tab stop
        fireEvent.pointerDown(item('src/lib.ts'))
        expect(tabStops()).toHaveLength(1)
        expect(item('src/lib.ts').tabIndex).toBe(0)
        expect(item('src/app.ts').tabIndex).toBe(-1)

        // 后续键盘导航从新 tab stop 继续
        fireEvent.keyDown(treeEl(), { key: 'ArrowDown' })
        expect(document.activeElement).toBe(item('README.md'))
        expect(item('README.md').tabIndex).toBe(0)
        expect(tabStops()).toHaveLength(1)
    })

    it('键盘展开/收起/选择提供 role=status 简短反馈', () => {
        render(<TreeHarness onSelectFile={vi.fn()} />)
        const tree = treeEl()

        fireEvent.keyDown(tree, { key: 'ArrowRight' })
        expect(screen.getByRole('status').textContent).toBe('Expanded src')

        fireEvent.keyDown(tree, { key: 'ArrowLeft' })
        expect(screen.getByRole('status').textContent).toBe('Collapsed src')

        fireEvent.keyDown(tree, { key: 'End' })
        fireEvent.keyDown(tree, { key: 'Enter' })
        expect(screen.getByRole('status').textContent).toBe('Selected README.md')
    })

    it('筛选态按可见结果导航，且不留下零个或多个 tab stop', () => {
        render(<TreeHarness initialExpanded={new Set(['src'])} />)

        fireEvent.change(screen.getByPlaceholderText('Search files...'), { target: { value: 'readme' } })
        expect(screen.getAllByRole('treeitem').map((el) => el.getAttribute('data-path'))).toEqual(['README.md'])
        expect(tabStops()).toHaveLength(1)

        // 唯一可见行成为焦点目标；↓ 不越界
        fireEvent.keyDown(treeEl(), { key: 'ArrowDown' })
        expect(document.activeElement).toBe(item('README.md'))

        // 清空筛选后仍恰有一个 tab stop
        fireEvent.change(screen.getByPlaceholderText('Search files...'), { target: { value: '' } })
        expect(tabStops()).toHaveLength(1)
    })

    it('筛选输入框内不被树快捷键劫持', () => {
        render(<TreeHarness />)
        const input = screen.getByPlaceholderText('Search files...')
        input.focus()

        fireEvent.keyDown(input, { key: 'ArrowDown' })
        expect(document.activeElement).toBe(input)
        fireEvent.keyDown(input, { key: 'Home' })
        expect(document.activeElement).toBe(input)
        fireEvent.keyDown(input, { key: 'Enter' })
        expect(document.activeElement).toBe(input)
    })
})

// ─── P09 #6 标签现场保持 ────────────────────────────────────────────────────

describe('P09 #6 标签现场保持', () => {
    it('两个 tab 的 scroll/anchor 分别保存，来回切换恢复不串台', () => {
        const { result } = renderHook(() => useFileBrowserPage())
        // 初始 ?path=a.ts → tab a.ts 激活
        expect(result.current.activeTabId).toBe('a.ts')

        act(() => result.current.handleSceneChange({ scrollTop: 120, anchor: 40 }))

        // 打开并切到 b.ts：无记录的新 tab 回顶部
        act(() => result.current.handleQuickOpenSelect('b.ts'))
        expect(result.current.activeTabId).toBe('b.ts')
        expect(result.current.activeTabScene).toEqual({ key: 'b.ts', scrollTop: 0, anchor: null })

        act(() => result.current.handleSceneChange({ scrollTop: 55, anchor: 7 }))

        // 切回 a.ts：恢复 a 的现场而不是 b 的
        act(() => result.current.handleTabActivate('a.ts'))
        expect(result.current.activeTabScene).toEqual({ key: 'a.ts', scrollTop: 120, anchor: 40 })

        // 再切回 b.ts：恢复 b 的现场
        act(() => result.current.handleTabActivate('b.ts'))
        expect(result.current.activeTabScene).toEqual({ key: 'b.ts', scrollTop: 55, anchor: 7 })
    })

    it('EditorView 单生命周期：按 scene key 恢复 scrollTop/anchor，不靠重建 viewer', () => {
        const onSceneChange = vi.fn()
        const { rerender } = render(
            <CodeMirrorViewer
                content="aaa"
                fileName="a.ts"
                extension="ts"
                targetLine={null}
                targetColumn={null}
                locale="en"
                sceneKey="tab-a"
                restoreScene={null}
                onSceneChange={onSceneChange}
            />,
        )
        expect(h.editorViews).toHaveLength(1)
        const view = h.editorViews[0]

        // 滚动上报现场
        view.scrollDOM.scrollTop = 88
        fireEvent.scroll(view.scrollDOM)
        expect(onSceneChange).toHaveBeenCalledWith({ scrollTop: 88, anchor: 0 })

        // 切到 tab-b：同一 EditorView 实例恢复 b 的现场
        rerender(
            <CodeMirrorViewer
                content="bbb"
                fileName="b.ts"
                extension="ts"
                targetLine={null}
                targetColumn={null}
                locale="en"
                sceneKey="tab-b"
                restoreScene={{ key: 'tab-b', scrollTop: 240, anchor: 0 }}
                onSceneChange={onSceneChange}
            />,
        )
        expect(h.editorViews).toHaveLength(1)
        expect(view.scrollDOM.scrollTop).toBe(240)
        expect(view.dispatched.some((tr: any) => tr?.selection?.anchor === 0)).toBe(true)
    })
})

describe('P09 #6 只读 CodeMirror 配置', () => {
    it('扩展不含 history()/historyKeymap，保留搜索/选择/F12/Shift-F12', async () => {
        const { history } = await import('@codemirror/commands')
        render(
            <CodeMirrorViewer
                content="const a = 1"
                fileName="a.ts"
                extension="ts"
                targetLine={null}
                targetColumn={null}
                locale="en"
            />,
        )
        expect(h.editorStateCreateCalls).toHaveLength(1)
        const cfg = h.editorStateCreateCalls[0] as { extensions: unknown[] }
        const serialized = JSON.stringify(cfg.extensions)
        expect(serialized).not.toContain('HISTORY_EXTENSION')
        expect(serialized).not.toContain('history-marker')
        expect(vi.mocked(history)).not.toHaveBeenCalled()

        const keymapExt = cfg.extensions.find(
            (e): e is { __keymap: unknown[] } => !!e && typeof e === 'object' && '__keymap' in e,
        )
        expect(keymapExt).toBeTruthy()
        const bindings = keymapExt!.__keymap
        expect(bindings.some((b: any) => b?.key === 'F12')).toBe(true)
        expect(bindings.some((b: any) => b?.key === 'Shift-F12')).toBe(true)
        expect(bindings).toContainEqual({ key: 'search-marker' })
        expect(bindings).toContainEqual({ key: 'default-marker' })
        expect(serialized).toContain('highlightSelectionMatches')
        expect(serialized).toContain('drawSelection')
    })
})

// ─── `?` 快捷键帮助 ─────────────────────────────────────────────────────────

describe('`?` 快捷键帮助', () => {
    it('非文本焦点按 ? 打开，Esc 正确关闭', () => {
        const { result } = renderHook(() => useFileBrowserPage())

        act(() => { fireEvent.keyDown(document.body, { key: '?' }) })
        expect(result.current.helpOpen).toBe(true)

        act(() => { fireEvent.keyDown(document.body, { key: 'Escape' }) })
        expect(result.current.helpOpen).toBe(false)
    })

    it('input/textarea/contenteditable 获焦时 ? 不触发', () => {
        const { result } = renderHook(() => useFileBrowserPage())

        const input = document.createElement('input')
        document.body.appendChild(input)
        input.focus()
        act(() => { fireEvent.keyDown(input, { key: '?' }) })
        expect(result.current.helpOpen).toBe(false)

        const textarea = document.createElement('textarea')
        document.body.appendChild(textarea)
        textarea.focus()
        act(() => { fireEvent.keyDown(textarea, { key: '?' }) })
        expect(result.current.helpOpen).toBe(false)

        const editable = document.createElement('div')
        editable.setAttribute('contenteditable', 'true')
        document.body.appendChild(editable)
        act(() => { fireEvent.keyDown(editable, { key: '?' }) })
        expect(result.current.helpOpen).toBe(false)

        input.remove()
        textarea.remove()
        editable.remove()
    })

    it('CodeMirror 编辑区（.cm-editor）内 ? 不触发', () => {
        const { result } = renderHook(() => useFileBrowserPage())

        const cm = document.createElement('div')
        cm.className = 'cm-editor'
        const content = document.createElement('div')
        content.className = 'cm-content'
        cm.appendChild(content)
        document.body.appendChild(cm)

        act(() => { fireEvent.keyDown(content, { key: '?' }) })
        expect(result.current.helpOpen).toBe(false)

        cm.remove()
    })

    it('页面宿主：? 打开真实 dialog 列出本页快捷键，关闭按钮与 Esc 可关闭', () => {
        render(<FileBrowserPage />)

        act(() => { fireEvent.keyDown(document.body, { key: '?' }) })
        const dialog = screen.getByRole('dialog')
        expect(within(dialog).getByText('Keyboard Shortcuts')).toBeTruthy()
        for (const keys of ['Ctrl/Cmd+Shift+P', 'Ctrl/Cmd+P', 'Ctrl/Cmd+B', 'Ctrl/Cmd+W', 'Ctrl/Cmd+Tab', '?', 'Esc']) {
            expect(within(dialog).getByText(keys)).toBeTruthy()
        }

        // 关闭按钮
        fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
        expect(screen.queryByRole('dialog')).toBeNull()

        // Esc 关闭
        act(() => { fireEvent.keyDown(document.body, { key: '?' }) })
        expect(screen.getByRole('dialog')).toBeTruthy()
        act(() => { fireEvent.keyDown(document.body, { key: 'Escape' }) })
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('帮助 dialog 按 locale 显示中文', () => {
        h.locale = 'zh'
        render(<FileBrowserPage />)

        act(() => { fireEvent.keyDown(document.body, { key: '?' }) })
        const dialog = screen.getByRole('dialog')
        expect(within(dialog).getByText('键盘快捷键')).toBeTruthy()
        expect(within(dialog).getByText('命令面板')).toBeTruthy()
    })

    it('页面内输入框获焦时 ? 不打开帮助', () => {
        render(<FileBrowserPage />)
        const input = document.createElement('input')
        document.body.appendChild(input)
        input.focus()
        act(() => { fireEvent.keyDown(input, { key: '?' }) })
        expect(screen.queryByRole('dialog')).toBeNull()
        input.remove()
    })
})
