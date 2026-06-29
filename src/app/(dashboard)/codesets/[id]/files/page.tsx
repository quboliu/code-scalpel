'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Code2, Files, GitBranch, List, Maximize2, MessageSquare, Minimize2, PanelLeft, Search, StickyNote } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { CodesetRightRail, type CodeSelectionRange, type CodesetRightRailTab } from '@/components/codeset-workspace/CodesetRightRail'
import { useI18n } from '@/lib/i18n'
import { useImmersive } from '@/components/layout/immersive-mode'
import { cn } from '@/lib/utils'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import type { PageResource } from '@/lib/cody/page-context'

import {
    FileTree,
    CodeMirrorViewer,
    TabBar,
    BreadcrumbNav,
    CommandPalette,
    AnalysisView,
    SymbolOutline,
    ReferencesPanel,
    SearchPanel,
    useFileBrowserStore,
    collectAllFilePaths,
    collectAncestorPaths,
    findFirstBrowsableFile,
    resolveRelativePath,
    nodeHasGraphFile,
    FILE_BROWSER_THEME_VARS,
    extToLanguage,
    filenameToLanguage,
    humanizeBytes,
} from '@/components/file-browser'

import type { ViewMode } from '@/components/file-browser'

export default function FileBrowserPage() {
    const { t, locale } = useI18n()
    const { immersive, toggleImmersive } = useImmersive()
    const setCodyExtraResources = useCodyPageContextStore((s) => s.setExtraResources)
    const params = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()
    const projectId = params.id as string

    // Store state
    const store = useFileBrowserStore()
    const {
        tabs, activeTabId, sidebarVisible, sidebarView, viewMode,
        commandPaletteOpen, quickOpenOpen,
        cursorLine, cursorColumn,
        openTab, closeTab, closeOtherTabs, closeTabsToRight, closeAllTabs, reorderTabs,
        setActiveTab, pinTab,
        setSidebarView, toggleSidebar, setViewMode,
        setCommandPaletteOpen, setQuickOpenOpen,
        setCursorPosition,
        referencesTarget, showReferences, setReferencesTarget, clearReferences,
    } = store

    // Local state
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [filter, setFilter] = useState('')
    const [graphFilterOn, setGraphFilterOn] = useState(false)
    const [rightRail, setRightRail] = useState<CodesetRightRailTab | null>(null)
    const [codeSelection, setCodeSelection] = useState<CodeSelectionRange | null>(null)

    const selectedPath = searchParams.get('path')
    const modeParam = searchParams.get('mode')
    const railParam = searchParams.get('rail')
    const lineParam = searchParams.get('line')
    const targetLine = lineParam ? parseInt(lineParam, 10) : null
    const colParam = searchParams.get('col')
    const targetColumn = colParam ? parseInt(colParam, 10) : null

    // ─── Data fetching ──────────────────────────────────────────────

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
        staleTime: 10 * 60 * 1000,
    })

    const { data: treeData, isLoading: treeLoading, error: treeError } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
        staleTime: 10 * 60 * 1000,
    })

    const knownFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (treeData?.root) collectAllFilePaths(treeData.root, paths)
        return paths
    }, [treeData])

    const { data: contentData, isLoading: contentLoading, error: contentError } = useQuery({
        queryKey: ['file-content', projectId, selectedPath],
        queryFn: () => api.files.content(projectId, selectedPath || ''),
        enabled: !!selectedPath && (knownFilePaths.size === 0 || knownFilePaths.has(selectedPath)),
        staleTime: 5 * 60 * 1000,
    })

    const { data: declarationsData } = useQuery({
        queryKey: ['file-declarations', projectId, selectedPath],
        queryFn: () => api.graph.analysis.fileDeclarations(projectId, selectedPath!),
        enabled: !!selectedPath,
        staleTime: 5 * 60 * 1000,
    })

    const { data: fileGraphData, isLoading: fileGraphLoading } = useQuery({
        queryKey: ['file-graph', projectId, selectedPath],
        queryFn: () => api.graph.fileGraph(projectId, selectedPath || ''),
        enabled: viewMode === 'analysis' && !!selectedPath,
        staleTime: 5 * 60 * 1000,
    })

    useEffect(() => {
        const resources: PageResource[] = [
            { type: 'codeset', id: projectId, name: project?.name },
        ]
        if (selectedPath) {
            resources.push({
                type: 'source_file',
                id: selectedPath,
                name: selectedPath.split('/').pop() || selectedPath,
                path: selectedPath,
                extension: contentData?.extension,
            })
        }
        setCodyExtraResources(resources)
        return () => setCodyExtraResources([])
    }, [contentData?.extension, project?.name, projectId, selectedPath, setCodyExtraResources])

    const { data: graphFileQueryData } = useQuery({
        queryKey: ['graph-file-paths', projectId],
        // CRITICAL：必须 WHERE n.project_id = $projectId 过滤当前 project。
        // 否则 Neo4j 跨所有 project 返回 10K 路径里全是其它语言的，filter 走完
        // 全部 mismatch → tree 空白（实际 bug 现象）。
        queryFn: () => api.graph.query(projectId, `MATCH (n) WHERE n.project_id = '${projectId}' AND n.file IS NOT NULL AND n.file <> "" WITH DISTINCT split(n.file, ":")[0] AS fp RETURN fp LIMIT 10000`),
        enabled: graphFilterOn,
        staleTime: 10 * 60 * 1000,
    })

    const graphFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (!graphFileQueryData?.rows) return paths
        for (const row of graphFileQueryData.rows) {
            const absPath = row[0] as string
            // 过滤明显的非源文件路径：空 / Go build cache / 各 frontend 的占位符（"N/A" 来自
            // Joern pysrc2cpg 等）/ 无扩展名（非文件标识符）
            if (!absPath || absPath === 'N/A' || absPath === '<empty>' || absPath === '<unknown>') continue
            if (absPath.includes('/go-build/')) continue
            if (!absPath.includes('.')) continue
            const segments = absPath.replace(/^\/+/, '').split('/')
            for (let i = 0; i < segments.length; i++) {
                paths.add(segments.slice(i).join('/'))
            }
        }
        return paths
    }, [graphFileQueryData])

    // ─── Navigation effects ─────────────────────────────────────────

    // Initialize expanded directories
    useEffect(() => {
        if (!treeData?.root?.children) return
        const next = new Set<string>()
        treeData.root.children.forEach((child) => { if (child.type === 'dir') next.add(child.path) })
        setExpanded(next)
    }, [treeData])

    // Auto-select first file
    useEffect(() => {
        const defaultPath = findFirstBrowsableFile(treeData?.root || null)
        if (!treeData?.root || selectedPath || !defaultPath) return
        const params = new URLSearchParams(searchParams.toString())
        params.set('path', defaultPath)
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
    }, [projectId, router, searchParams, selectedPath, treeData])

    // Resolve relative paths
    useEffect(() => {
        if (!selectedPath || knownFilePaths.size === 0) return
        if (knownFilePaths.has(selectedPath)) return
        const resolved = resolveRelativePath(selectedPath, knownFilePaths)
        if (resolved) {
            const params = new URLSearchParams(searchParams.toString())
            params.set('path', resolved)
            router.replace(`/codesets/${projectId}/files?${params.toString()}`)
        }
    }, [selectedPath, knownFilePaths, projectId, router, searchParams])

    // Expand ancestors of selected file
    useEffect(() => {
        if (!selectedPath) return
        setExpanded((prev) => {
            const next = new Set(prev)
            collectAncestorPaths(selectedPath).forEach((segment) => next.add(segment))
            return next
        })
    }, [selectedPath])

    // Sync selected path to tab — only react to selectedPath changes.
    // Using a ref for activeTabId avoids re-running when closing tabs
    // (which changes activeTabId before URL updates, causing a stale reopen).
    const activeTabIdRef = useRef(activeTabId)
    activeTabIdRef.current = activeTabId

    useEffect(() => {
        if (!selectedPath) return
        const name = selectedPath.split('/').pop() || selectedPath
        if (activeTabIdRef.current !== selectedPath) {
            openTab(selectedPath, name, true)
        }
    }, [selectedPath, openTab])

    // ─── Callbacks ──────────────────────────────────────────────────

    const toggleExpand = useCallback((path: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(path)) next.delete(path)
            else next.add(path)
            return next
        })
    }, [])

    const updateSelectedPath = useCallback((nextPath: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('path', nextPath)
        params.delete('line')
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
    }, [projectId, router, searchParams])

    const handleFileSelect = useCallback((path: string, name: string) => {
        openTab(path, name, true)
        updateSelectedPath(path)
    }, [openTab, updateSelectedPath])

    useEffect(() => {
        const nextMode: ViewMode = modeParam === 'analysis' ? 'analysis' : 'code'
        if (viewMode !== nextMode) {
            setViewMode(nextMode)
        }
    }, [modeParam, setViewMode, viewMode])

    useEffect(() => {
        if (railParam === 'annotations' || railParam === 'cody') setRightRail(railParam)
    }, [railParam])

    useEffect(() => {
        setCodeSelection(null)
    }, [selectedPath])

    const updateModeParam = useCallback((nextMode: ViewMode) => {
        setViewMode(nextMode)
        const params = new URLSearchParams(searchParams.toString())
        if (nextMode === 'analysis') {
            params.set('mode', 'analysis')
        } else {
            params.delete('mode')
        }
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
    }, [projectId, router, searchParams, setViewMode])

    const handleFileDoubleClick = useCallback((path: string) => {
        pinTab(path)
    }, [pinTab])

    const handleTabActivate = useCallback((id: string) => {
        setActiveTab(id)
        updateSelectedPath(id)
    }, [setActiveTab, updateSelectedPath])

    const handleTabClose = useCallback((id: string) => {
        closeTab(id)
        const state = useFileBrowserStore.getState()
        const remaining = state.tabs.filter(t => t.id !== id)
        if (remaining.length > 0) {
            // Determine which tab will be active after close
            const idx = tabs.findIndex(t => t.id === id)
            const newActive = idx >= remaining.length
                ? remaining[remaining.length - 1]
                : remaining[Math.min(idx, remaining.length - 1)]
            if (newActive) updateSelectedPath(newActive.path)
        } else {
            // No tabs left
            const params = new URLSearchParams(searchParams.toString())
            params.delete('path')
            params.delete('line')
            router.replace(`/codesets/${projectId}/files?${params.toString()}`)
        }
    }, [closeTab, tabs, updateSelectedPath, projectId, router, searchParams])

    const handleTabDoubleClick = useCallback((id: string) => {
        pinTab(id)
    }, [pinTab])

    const handleCursorChange = useCallback((line: number, col: number) => {
        setCursorPosition(line, col)
    }, [setCursorPosition])

    const toggleRightRail = useCallback((tab: CodesetRightRailTab) => {
        setRightRail((current) => current === tab ? null : tab)
    }, [])

    // Go to line (from Symbol Outline)
    const handleGoToLine = useCallback((line: number) => {
        const params = new URLSearchParams(searchParams.toString())
        if (selectedPath) params.set('path', selectedPath)
        params.set('line', String(line))
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
    }, [projectId, router, searchParams, selectedPath])

    // Go to definition: open target file at specific line (and optionally column)
    const handleGoToDefinition = useCallback((file: string, line: number, column?: number) => {
        // Resolve file path — may be absolute, try to match against known paths
        let targetPath = file
        if (!knownFilePaths.has(targetPath)) {
            const resolved = resolveRelativePath(targetPath, knownFilePaths)
            if (resolved) targetPath = resolved
        }
        const name = targetPath.split('/').pop() || targetPath
        openTab(targetPath, name, false)
        const params = new URLSearchParams(searchParams.toString())
        params.set('path', targetPath)
        params.set('line', String(line))
        if (column && column > 0) {
            params.set('col', String(column))
        } else {
            params.delete('col')
        }
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
    }, [projectId, router, searchParams, knownFilePaths, openTab])

    // Search navigate: open file at line (name used for tab)
    const handleSearchNavigate = useCallback((file: string, line: number, name: string) => {
        handleGoToDefinition(file, line)
    }, [handleGoToDefinition])

    // Find all references
    const handleFindReferences = useCallback((entityId: string, entityName: string, entityKind: string) => {
        setReferencesTarget({ entityId, entityName, entityKind })
    }, [setReferencesTarget])

    // Quick open: select file and close
    const handleQuickOpenSelect = useCallback((path: string) => {
        const name = path.split('/').pop() || path
        openTab(path, name, false)
        updateSelectedPath(path)
    }, [openTab, updateSelectedPath])

    // ─── Keyboard shortcuts ─────────────────────────────────────────

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const ctrl = e.ctrlKey || e.metaKey

            // Ctrl+Shift+P — Command Palette
            if (ctrl && e.shiftKey && e.key === 'P') {
                e.preventDefault()
                setCommandPaletteOpen(true)
                return
            }
            // Ctrl+P — Quick Open
            if (ctrl && !e.shiftKey && e.key === 'p') {
                e.preventDefault()
                setQuickOpenOpen(true)
                return
            }
            // Ctrl+B — Toggle Sidebar
            if (ctrl && e.key === 'b') {
                e.preventDefault()
                toggleSidebar()
                return
            }
            // Ctrl+W — Close current tab
            if (ctrl && e.key === 'w') {
                e.preventDefault()
                if (activeTabId) handleTabClose(activeTabId)
                return
            }
            // Ctrl+Tab — Next tab
            if (ctrl && e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault()
                if (tabs.length > 1 && activeTabId) {
                    const idx = tabs.findIndex(t => t.id === activeTabId)
                    const next = tabs[(idx + 1) % tabs.length]
                    handleTabActivate(next.id)
                }
                return
            }
            // Ctrl+Shift+Tab — Previous tab
            if (ctrl && e.key === 'Tab' && e.shiftKey) {
                e.preventDefault()
                if (tabs.length > 1 && activeTabId) {
                    const idx = tabs.findIndex(t => t.id === activeTabId)
                    const prev = tabs[(idx - 1 + tabs.length) % tabs.length]
                    handleTabActivate(prev.id)
                }
                return
            }
            // Escape — close palette
            if (e.key === 'Escape') {
                if (commandPaletteOpen) setCommandPaletteOpen(false)
                if (quickOpenOpen) setQuickOpenOpen(false)
                return
            }
        }

        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [activeTabId, tabs, commandPaletteOpen, quickOpenOpen, handleTabClose, handleTabActivate, toggleSidebar, setCommandPaletteOpen, setQuickOpenOpen])

    // ─── Command palette commands ───────────────────────────────────

    const commands = useMemo(() => [
        {
            id: 'toggle-sidebar',
            labelEn: 'Toggle Sidebar',
            labelZh: '切换侧栏',
            category: 'View',
            shortcut: 'Ctrl+B',
            action: toggleSidebar,
        },
        {
            id: 'view-code',
            labelEn: 'Switch to Code View',
            labelZh: '切换到代码视图',
            category: 'View',
            action: () => updateModeParam('code'),
        },
        {
            id: 'view-analysis',
            labelEn: 'Switch to Analysis View',
            labelZh: '切换到分析视图',
            category: 'View',
            action: () => updateModeParam('analysis'),
        },
        {
            id: 'close-tab',
            labelEn: 'Close Active Tab',
            labelZh: '关闭当前标签',
            category: 'Tab',
            shortcut: 'Ctrl+W',
            action: () => { if (activeTabId) handleTabClose(activeTabId) },
        },
        {
            id: 'close-all-tabs',
            labelEn: 'Close All Tabs',
            labelZh: '关闭所有标签',
            category: 'Tab',
            action: closeAllTabs,
        },
        {
            id: 'quick-open',
            labelEn: 'Quick Open File',
            labelZh: '快速打开文件',
            category: 'File',
            shortcut: 'Ctrl+P',
            action: () => setQuickOpenOpen(true),
        },
    ], [activeTabId, closeAllTabs, handleTabClose, setQuickOpenOpen, toggleSidebar, updateModeParam])

    // ─── Derived state ──────────────────────────────────────────────

    const activeTab = tabs.find(t => t.id === activeTabId)
    const fileName = activeTab?.name || null
    const fileExtension = contentData?.extension || null
    const totalLines = contentData?.line_count ?? null
    const languageLabel = fileName
        ? filenameToLanguage(fileName) || extToLanguage(fileExtension || '')
        : null
    const fileSize = contentData?.size ?? null
    const sidebarTabs = [
        { view: 'explorer' as const, icon: Files, label: locale === 'zh' ? '文件' : 'Files' },
        { view: 'search' as const, icon: Search, label: locale === 'zh' ? '搜索' : 'Search' },
        { view: 'outline' as const, icon: List, label: locale === 'zh' ? '大纲' : 'Outline' },
    ]

    // ─── Render ─────────────────────────────────────────────────────

    return (
        <div
            className="flex flex-1 flex-col overflow-hidden bg-[var(--fb-bg)]"
            style={FILE_BROWSER_THEME_VARS as CSSProperties}
        >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--fb-border)] bg-[var(--fb-bg)] px-3 py-2">
                <div className="flex items-center gap-2 text-[13px] min-w-0">
                    <Link href={`/codesets/${projectId}`} className="text-[var(--fb-text-muted)] hover:text-[var(--fb-text)] transition-colors shrink-0">
                        {t('common.backToCodeset')}
                    </Link>
                    <span className="text-[var(--fb-text-divider)]">/</span>
                    <span className="text-[var(--fb-text)] font-medium truncate">{project?.name || t('files.title')}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={toggleSidebar}
                        title={sidebarVisible ? (locale === 'zh' ? '隐藏侧栏' : 'Hide sidebar') : (locale === 'zh' ? '显示侧栏' : 'Show sidebar')}
                        className={cn(
                            'inline-flex items-center rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-1.5 transition-colors',
                            sidebarVisible
                                ? 'text-[var(--fb-text)]'
                                : 'text-[var(--fb-text-muted)] hover:text-[var(--fb-text)]',
                        )}
                    >
                        <PanelLeft className="h-3.5 w-3.5" />
                    </button>
                    {/* View mode toggle */}
                    {selectedPath && (
                        <div className="inline-flex rounded border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-0.5">
                            <button type="button" onClick={() => updateModeParam('code')}
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${viewMode === 'code' ? 'bg-[var(--fb-bg)] text-[var(--fb-text)]' : 'text-[var(--fb-text-muted)] hover:text-[var(--fb-text)]'}`}>
                                <Code2 className="h-3 w-3" />
                                {locale === 'zh' ? '代码' : 'Code'}
                            </button>
                            <button type="button" onClick={() => updateModeParam('analysis')}
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${viewMode === 'analysis' ? 'bg-[var(--fb-bg)] text-[var(--fb-text)]' : 'text-[var(--fb-text-muted)] hover:text-[var(--fb-text)]'}`}>
                                <GitBranch className="h-3 w-3" />
                                {locale === 'zh' ? '分析' : 'Analysis'}
                            </button>
                        </div>
                    )}
                    <button type="button" onClick={toggleImmersive} title={immersive ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
                        className="inline-flex items-center rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-1.5 text-[var(--fb-text-muted)] hover:text-[var(--fb-text)] transition-colors">
                        {immersive ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                    <Button
                        type="button"
                        variant={rightRail === 'annotations' ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() => toggleRightRail('annotations')}
                        className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                    >
                        <StickyNote className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '批注' : 'Notes'}
                    </Button>
                    <Button
                        type="button"
                        variant={rightRail === 'cody' ? 'secondary' : 'outline'}
                        size="sm"
                        onClick={() => toggleRightRail('cody')}
                        className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                    >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Cody
                    </Button>
                </div>
            </div>

            <div className="flex min-h-0 flex-1">
                {sidebarVisible && (
                    <div className="w-[260px] shrink-0 border-r border-[var(--fb-border)] overflow-hidden">
                        <div className="border-b border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3 py-2">
                            <div className="flex items-center gap-1 rounded-lg bg-[var(--fb-bg-tertiary)] p-0.5">
                                {sidebarTabs.map(({ view, icon: Icon, label }) => (
                                    <button
                                        key={view}
                                        type="button"
                                        onClick={() => {
                                            if (sidebarView !== view) setSidebarView(view)
                                        }}
                                        className={cn(
                                            'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium transition-colors',
                                            sidebarView === view
                                                ? 'bg-white text-gray-950 shadow-sm'
                                                : 'text-gray-500 hover:text-gray-900',
                                        )}
                                    >
                                        <Icon className="h-3.5 w-3.5" />
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {sidebarView === 'explorer' ? (
                            treeLoading ? (
                                <div className="px-3 py-4 text-[13px] text-[var(--fb-text-muted)]">{t('files.loadingTree')}</div>
                            ) : treeError ? (
                                <div className="px-3 py-4 text-[13px] text-red-400">{t('files.treeLoadError')}</div>
                            ) : (
                                <FileTree
                                    root={treeData?.root || null}
                                    expanded={expanded}
                                    selectedPath={selectedPath}
                                    filter={filter}
                                    graphFilterOn={graphFilterOn}
                                    graphFilePaths={graphFilePaths}
                                    totalFiles={treeData?.total_files || 0}
                                    totalDirs={treeData?.total_dirs || 0}
                                    locale={locale}
                                    onFilterChange={setFilter}
                                    onGraphFilterChange={setGraphFilterOn}
                                    onToggleExpand={toggleExpand}
                                    onSelectFile={handleFileSelect}
                                    onDoubleClickFile={handleFileDoubleClick}
                                />
                            )
                        ) : sidebarView === 'outline' ? (
                            <SymbolOutline
                                projectId={projectId}
                                filePath={selectedPath}
                                locale={locale}
                                onGoToLine={handleGoToLine}
                                onFindReferences={handleFindReferences}
                            />
                        ) : (
                            <SearchPanel
                                projectId={projectId}
                                locale={locale}
                                onNavigate={handleSearchNavigate}
                            />
                        )}
                    </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col">
                    <TabBar
                        tabs={tabs}
                        activeTabId={activeTabId}
                        locale={locale}
                        onActivate={handleTabActivate}
                        onClose={handleTabClose}
                        onDoubleClick={handleTabDoubleClick}
                        onCloseOthers={closeOtherTabs}
                        onCloseToRight={closeTabsToRight}
                        onCloseAll={closeAllTabs}
                        onReorder={reorderTabs}
                    />

                    <BreadcrumbNav path={selectedPath} locale={locale} />

                    <div className="min-h-0 flex-1 flex flex-col overflow-hidden bg-[var(--fb-bg)]">
                        <div className="min-h-0 flex-1 overflow-hidden">
                        {!selectedPath ? (
                            <div className="flex h-full flex-col items-center justify-center gap-3 text-[var(--fb-text-muted)]">
                                <Code2 className="h-12 w-12 opacity-20" />
                                <p className="text-[14px]">{t('files.pickFile')}</p>
                                <div className="flex flex-col items-center gap-1 text-[12px]">
                                    <span>Ctrl+P — {locale === 'zh' ? '快速打开' : 'Quick Open'}</span>
                                    <span>Ctrl+B — {locale === 'zh' ? '切换侧栏' : 'Toggle Sidebar'}</span>
                                    <span>Ctrl+Shift+P — {locale === 'zh' ? '命令面板' : 'Command Palette'}</span>
                                </div>
                            </div>
                        ) : viewMode === 'analysis' ? (
                            fileGraphLoading ? (
                                <div className="p-6 text-[13px] text-[var(--fb-text-muted)]">{locale === 'zh' ? '正在加载图谱数据...' : 'Loading graph data...'}</div>
                            ) : fileGraphData && fileGraphData.nodes && fileGraphData.nodes.length > 0 ? (
                                <AnalysisView data={fileGraphData} locale={locale} />
                            ) : (
                                <div className="flex h-full items-center justify-center">
                                    <div className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-6 text-center text-[13px] text-[var(--fb-text-muted)]">
                                        {locale === 'zh' ? '该文件没有找到实体节点。请确保该文件已被分析。' : 'No entity nodes found for this file. Make sure it has been analyzed.'}
                                    </div>
                                </div>
                            )
                        ) : contentLoading ? (
                            <div className="flex h-full items-center justify-center text-[13px] text-[var(--fb-text-muted)]">{t('files.loadingContent')}</div>
                        ) : contentError ? (
                            <div className="p-6 text-[13px] text-red-400">{t('files.contentLoadError')}</div>
                        ) : contentData ? (
                            contentData.is_binary ? (
                                <div className="flex h-full items-center justify-center">
                                    <div className="rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-6 text-center">
                                        <p className="text-[14px] font-medium text-[var(--fb-text)]">{t('files.binaryTitle')}</p>
                                        <p className="mt-1 text-[12px] text-[var(--fb-text-muted)]">{t('files.binaryHint')}</p>
                                    </div>
                                </div>
                            ) : (
                                <CodeMirrorViewer
                                    content={contentData.content}
                                    fileName={activeTab?.name || ''}
                                    extension={contentData.extension || ''}
                                    targetLine={targetLine}
                                    targetColumn={targetColumn}
                                    truncated={contentData.truncated}
                                    locale={locale}
                                    projectId={projectId}
                                    declarations={declarationsData || undefined}
                                    onCursorChange={handleCursorChange}
                                    onSelectionChange={setCodeSelection}
                                    onGoToDefinition={handleGoToDefinition}
                                    onFindReferences={handleFindReferences}
                                />
                            )
                        ) : (
                            <div className="flex h-full items-center justify-center text-[13px] text-[var(--fb-text-muted)]">{t('files.noContent')}</div>
                        )}
                        </div>

                        <div className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3 text-[11px] text-[var(--fb-text-muted)]">
                            <div className="flex min-w-0 items-center gap-2">
                                <span className="truncate text-[var(--fb-text)]">{fileName || (locale === 'zh' ? '未选择文件' : 'No file selected')}</span>
                                {contentData?.truncated && (
                                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
                                        {locale === 'zh' ? '已截断' : 'Truncated'}
                                    </span>
                                )}
                            </div>
                            <div className="hidden shrink-0 items-center gap-3 sm:flex">
                                {languageLabel && <span className="uppercase">{languageLabel}</span>}
                                {typeof fileSize === 'number' && <span>{humanizeBytes(fileSize)}</span>}
                                {totalLines !== null && <span>{totalLines} {locale === 'zh' ? '行' : 'lines'}</span>}
                                {selectedPath && <span>Ln {cursorLine}, Col {cursorColumn}</span>}
                                <span>UTF-8</span>
                            </div>
                        </div>

                    {showReferences && referencesTarget && (
                        <ReferencesPanel
                            projectId={projectId}
                            entityId={referencesTarget.entityId}
                            entityName={referencesTarget.entityName}
                            entityKind={referencesTarget.entityKind}
                            locale={locale}
                            onClose={clearReferences}
                            onNavigate={handleGoToDefinition}
                        />
                    )}
                    </div>
                </div>
                {rightRail ? (
                    <CodesetRightRail
                        projectId={projectId}
                        activePath={selectedPath || ''}
                        selection={codeSelection}
                        activeTab={rightRail}
                        onTabChange={setRightRail}
                        onClose={() => setRightRail(null)}
                        codyContext={{
                            surface: 'code',
                            title: 'Code',
                            projectName: project?.name,
                            activePath: selectedPath || '',
                            referenceKind: 'file',
                        }}
                    />
                ) : null}
            </div>

            <CommandPalette
                open={commandPaletteOpen}
                mode="commands"
                commands={commands}
                fileRoot={treeData?.root || null}
                locale={locale}
                onClose={() => setCommandPaletteOpen(false)}
                onSelectFile={handleQuickOpenSelect}
            />

            {/* Quick Open */}
            <CommandPalette
                open={quickOpenOpen}
                mode="files"
                commands={[]}
                fileRoot={treeData?.root || null}
                locale={locale}
                onClose={() => setQuickOpenOpen(false)}
                onSelectFile={handleQuickOpenSelect}
            />
        </div>
    )
}
