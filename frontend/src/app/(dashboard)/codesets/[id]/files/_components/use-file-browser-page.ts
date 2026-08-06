'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { CodeSelectionRange } from '@/components/codeset-workspace/CodesetRightRail'
import { useI18n } from '@/lib/i18n'
import { useImmersive } from '@/components/layout/immersive-mode'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import { useFilesTopbarControlsStore } from '@/stores/useFilesTopbarControlsStore'
import type { PageResource } from '@/lib/cody/page-context'

import {
    useFileBrowserStore,
    collectAllFilePaths,
    collectAncestorPaths,
    findFirstBrowsableFile,
    resolveRelativePath,
    extToLanguage,
    filenameToLanguage,
} from '@/components/file-browser'

import type { ViewMode } from '@/components/file-browser'

interface PaletteCommand {
    id: string
    labelEn: string
    labelZh: string
    category: string
    shortcut?: string
    action: () => void
}

export function useFileBrowserPage() {
    const { t, locale } = useI18n()
    const { immersive, toggleImmersive } = useImmersive()
    const setCodyExtraResources = useCodyPageContextStore((s) => s.setExtraResources)
    const setFilesTopbarControls = useFilesTopbarControlsStore((s) => s.setControls)
    const resetFilesTopbarControls = useFilesTopbarControlsStore((s) => s.reset)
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
    const [rightRail, setRightRail] = useState<'annotations' | null>(null)
    const [codeSelection, setCodeSelection] = useState<CodeSelectionRange | null>(null)
    const [helpOpen, setHelpOpen] = useState(false)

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

    const { data: treeData, isLoading: treeLoading, error: treeError, refetch: treeQueryRefetch } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
        staleTime: 10 * 60 * 1000,
    })

    const knownFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (treeData?.root) collectAllFilePaths(treeData.root, paths)
        return paths
    }, [treeData])

    const { data: contentData, isLoading: contentLoading, error: contentError, refetch: contentQueryRefetch } = useQuery({
        queryKey: ['file-content', projectId, selectedPath],
        queryFn: () => api.files.content(projectId, selectedPath || ''),
        enabled: !!selectedPath && (knownFilePaths.size === 0 || knownFilePaths.has(selectedPath)),
        staleTime: 5 * 60 * 1000,
    })

    const treeRefetch = useCallback(() => {
        void treeQueryRefetch()
    }, [treeQueryRefetch])

    const contentRefetch = useCallback(() => {
        void contentQueryRefetch()
    }, [contentQueryRefetch])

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

    // ─── T7-I #6 标签现场保持 ────────────────────────────────────────
    // 每个 tab id 的代码现场（滚动位置 + 选择锚点），仅存本页面 session 内存。
    // tab id 即文件路径（见 store 的 pathToId），重排/预览转固定不改变 id，
    // 同名不同路径的文件不会共享条目，因此不会串台。
    const tabScenesRef = useRef(new Map<string, { scrollTop: number; anchor: number | null }>())
    const [activeTabScene, setActiveTabScene] = useState<{ key: string; scrollTop: number; anchor: number | null } | null>(null)

    const handleSceneChange = useCallback((scene: { scrollTop: number; anchor: number | null }) => {
        const id = activeTabIdRef.current
        if (id) tabScenesRef.current.set(id, scene)
    }, [])

    // tab 切换时取出该 tab 的现场交给 viewer 恢复；无记录的新 tab 回顶部。
    useEffect(() => {
        if (!activeTabId) {
            setActiveTabScene(null)
            return
        }
        const saved = tabScenesRef.current.get(activeTabId)
        setActiveTabScene({
            key: activeTabId,
            scrollTop: saved?.scrollTop ?? 0,
            anchor: saved?.anchor ?? null,
        })
    }, [activeTabId])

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
        if (railParam === 'annotations') setRightRail('annotations')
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

    const toggleRightRail = useCallback((tab: 'annotations') => {
        setRightRail((current) => current === tab ? null : tab)
    }, [])

    useEffect(() => () => resetFilesTopbarControls(), [resetFilesTopbarControls])

    useEffect(() => {
        setFilesTopbarControls({
            visible: true,
            selectedPath: selectedPath || null,
            sidebarVisible,
            viewMode,
            notesOpen: rightRail === 'annotations',
            toggleSidebar,
            setMode: updateModeParam,
            toggleNotes: () => toggleRightRail('annotations'),
        })
    }, [
        rightRail,
        selectedPath,
        setFilesTopbarControls,
        sidebarVisible,
        toggleRightRail,
        toggleSidebar,
        updateModeParam,
        viewMode,
    ])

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
            // ? — 快捷键帮助（焦点在文本入口/CodeMirror 时不劫持）
            if (e.key === '?' && !ctrl && !e.altKey) {
                const target = e.target as HTMLElement | null
                if (target?.closest?.('input, textarea, select, [contenteditable="true"], .cm-editor')) return
                e.preventDefault()
                setHelpOpen(true)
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

    // T7-I：帮助 dialog 打开期间，Esc 在捕获阶段就地关闭并阻断传播——
    // 不泄漏给沉浸模式等外层快捷键（与 T7-H 捕获守卫同策略、互不干扰）。
    useEffect(() => {
        if (!helpOpen) return
        const handler = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            e.stopImmediatePropagation()
            setHelpOpen(false)
        }
        window.addEventListener('keydown', handler, true)
        return () => window.removeEventListener('keydown', handler, true)
    }, [helpOpen])

    // ─── Command palette commands ───────────────────────────────────

    const commands = useMemo<PaletteCommand[]>(() => [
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

    return {
        t, locale, immersive, toggleImmersive, projectId,

        // store-derived
        tabs, activeTabId, sidebarVisible, sidebarView, viewMode,
        commandPaletteOpen, quickOpenOpen, cursorLine, cursorColumn,
        referencesTarget, showReferences,
        closeOtherTabs, closeTabsToRight, closeAllTabs, reorderTabs,
        setSidebarView, toggleSidebar, setCommandPaletteOpen, setQuickOpenOpen,
        clearReferences,

        // local ui state
        expanded, filter, setFilter, graphFilterOn, setGraphFilterOn,
        rightRail, setRightRail, codeSelection, setCodeSelection,
        helpOpen, setHelpOpen,

        // T7-I #6 标签现场
        activeTabScene, handleSceneChange,

        // url-derived
        selectedPath, targetLine, targetColumn,

        // queries
        treeData, treeLoading, treeError, treeRefetch,
        contentData, contentLoading, contentError, contentRefetch,
        declarationsData,
        fileGraphData, fileGraphLoading,
        graphFilePaths,

        // callbacks
        toggleExpand,
        handleFileSelect, handleFileDoubleClick,
        handleTabActivate, handleTabClose, handleTabDoubleClick,
        handleCursorChange, toggleRightRail,
        handleGoToLine, handleGoToDefinition, handleSearchNavigate,
        handleFindReferences, handleQuickOpenSelect, updateModeParam,

        // command palette
        commands,

        // derived display
        activeTab, fileName, fileExtension, totalLines, languageLabel, fileSize,
    }
}

export type FileBrowserPageState = ReturnType<typeof useFileBrowserPage>
