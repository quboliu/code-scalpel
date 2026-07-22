import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso'
import { Search, Filter } from 'lucide-react'
import { FileTreeItem } from './file-tree-item'
import { flattenTree } from './utils'
import type { FileNode, FlatTreeNode } from './types'

interface FileTreeProps {
    root: FileNode | null
    expanded: Set<string>
    selectedPath: string | null
    filter: string
    graphFilterOn: boolean
    graphFilePaths: Set<string>
    totalFiles: number
    totalDirs: number
    locale: string
    onFilterChange: (v: string) => void
    onGraphFilterChange: (v: boolean) => void
    onToggleExpand: (path: string) => void
    onSelectFile: (path: string, name: string) => void
    onDoubleClickFile: (path: string) => void
}

/** 焦点行防卸载的额外渲染余量（px），配合 rangeChanged + scrollIntoView 重试。 */
const VIEWPORT_OVERSCAN_PX = 320

export const FileTree = React.memo(function FileTree({
    root,
    expanded,
    selectedPath,
    filter,
    graphFilterOn,
    graphFilePaths,
    totalFiles,
    totalDirs,
    locale,
    onFilterChange,
    onGraphFilterChange,
    onToggleExpand,
    onSelectFile,
    onDoubleClickFile,
}: FileTreeProps) {
    const flatList = useMemo(() => {
        if (!root) return []
        return flattenTree(root, expanded, 0, filter, graphFilterOn, graphFilePaths)
    }, [root, expanded, filter, graphFilterOn, graphFilePaths])

    // 同级 posinset/setsize 与父路径表：扁平列表按先序排列，depth 栈可还原兄弟分组。
    const { treeMeta, parentByPath, indexByPath } = useMemo(() => {
        const treeMeta = new Map<string, { posInSet: number; setSize: number }>()
        const parentByPath = new Map<string, string | null>()
        const indexByPath = new Map<string, number>()
        const groups = new Map<string, string[]>() // parentPath（'' = 根层）→ 有序子路径
        const lastAtDepth: string[] = []
        flatList.forEach((item, index) => {
            const parentPath = item.depth === 0 ? null : lastAtDepth[item.depth - 1] ?? null
            const key = parentPath ?? ''
            const siblings = groups.get(key)
            if (siblings) siblings.push(item.node.path)
            else groups.set(key, [item.node.path])
            parentByPath.set(item.node.path, parentPath)
            indexByPath.set(item.node.path, index)
            lastAtDepth[item.depth] = item.node.path
        })
        for (const siblings of groups.values()) {
            siblings.forEach((p, i) => treeMeta.set(p, { posInSet: i + 1, setSize: siblings.length }))
        }
        return { treeMeta, parentByPath, indexByPath }
    }, [flatList])

    // 筛选/图谱筛选会强制展开（见 flattenTree 的 forceExpand），此时 ← 不收起、直接回父项。
    const forceExpand = !!(filter || (graphFilterOn && graphFilePaths.size > 0))

    // ─── Roving tabindex + 键盘焦点 ─────────────────────────────────
    const [focusedPath, setFocusedPath] = useState<string | null>(null)
    const containerRef = useRef<HTMLDivElement | null>(null)
    const virtuosoRef = useRef<VirtuosoHandle | null>(null)
    const pendingFocusRef = useRef<string | null>(null)
    const visibleRangeRef = useRef<{ startIndex: number; endIndex: number }>({ startIndex: 0, endIndex: 0 })

    // 可见节点中恰有一个 tab stop：优先焦点行，其次当前已选文件，否则首个可见节点。
    const activePath = useMemo(() => {
        if (flatList.length === 0) return null
        if (focusedPath && indexByPath.has(focusedPath)) return focusedPath
        if (selectedPath && indexByPath.has(selectedPath)) return selectedPath
        return flatList[0].node.path
    }, [flatList, focusedPath, selectedPath, indexByPath])

    const focusTreeItem = useCallback((path: string) => {
        pendingFocusRef.current = path
        setFocusedPath(path)
        const index = indexByPath.get(path)
        if (index != null) virtuosoRef.current?.scrollIntoView({ index, behavior: 'auto' })
    }, [indexByPath])

    // 焦点真实落位：目标行若被 Virtuoso 卸载则再次滚动请求，待其挂载后本 effect 重试，
    // 保证焦点移动后 DOM 焦点一定落在目标 treeitem 上。
    useEffect(() => {
        const pending = pendingFocusRef.current
        if (!pending) return
        const host = containerRef.current
        if (!host) return
        const items = host.querySelectorAll<HTMLElement>('[role="treeitem"]')
        for (const el of items) {
            if (el.getAttribute('data-path') === pending) {
                el.focus()
                pendingFocusRef.current = null
                return
            }
        }
        const index = indexByPath.get(pending)
        if (index == null) {
            // 目标已不可见（筛选/收起）：放弃本次落位，roving 由 activePath 兜底。
            pendingFocusRef.current = null
            return
        }
        const range = visibleRangeRef.current
        if (index < range.startIndex || index > range.endIndex) {
            virtuosoRef.current?.scrollIntoView({ index, behavior: 'auto' })
        }
    })

    const handleRangeChanged = useCallback((range: { startIndex: number; endIndex: number }) => {
        visibleRangeRef.current = range
    }, [])

    const handleFocusItem = useCallback((path: string) => {
        setFocusedPath(path)
    }, [])

    // ─── 键盘导航的状态播报（role="status"，仅树键盘的非破坏性变化）───
    const [announcement, setAnnouncement] = useState('')

    const handleTreeKeyDown = useCallback((e: React.KeyboardEvent) => {
        // 输入框/可编辑区域不被树快捷键劫持（筛选框在树容器外，此处防御其它交互元素）。
        const target = e.target as HTMLElement | null
        if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return
        if (!activePath || flatList.length === 0) return
        const index = indexByPath.get(activePath)
        if (index == null) return
        const current = flatList[index]
        const { node, isDir, isExpanded } = current

        switch (e.key) {
            case 'ArrowDown': {
                e.preventDefault()
                const next = flatList[Math.min(index + 1, flatList.length - 1)]
                focusTreeItem(next.node.path)
                break
            }
            case 'ArrowUp': {
                e.preventDefault()
                const prev = flatList[Math.max(index - 1, 0)]
                focusTreeItem(prev.node.path)
                break
            }
            case 'ArrowRight': {
                e.preventDefault()
                if (!isDir) break
                if (!isExpanded) {
                    onToggleExpand(node.path)
                    setAnnouncement(locale === 'zh' ? `已展开 ${node.name}` : `Expanded ${node.name}`)
                } else {
                    const child = flatList[index + 1]
                    if (child && child.depth === current.depth + 1) focusTreeItem(child.node.path)
                }
                break
            }
            case 'ArrowLeft': {
                e.preventDefault()
                if (isDir && isExpanded && !forceExpand) {
                    onToggleExpand(node.path)
                    setAnnouncement(locale === 'zh' ? `已收起 ${node.name}` : `Collapsed ${node.name}`)
                } else {
                    const parent = parentByPath.get(node.path)
                    if (parent) focusTreeItem(parent)
                }
                break
            }
            case 'Home': {
                e.preventDefault()
                focusTreeItem(flatList[0].node.path)
                break
            }
            case 'End': {
                e.preventDefault()
                focusTreeItem(flatList[flatList.length - 1].node.path)
                break
            }
            case 'Enter':
            case ' ': {
                e.preventDefault()
                if (isDir) {
                    if (!forceExpand) onToggleExpand(node.path)
                    setAnnouncement(locale === 'zh'
                        ? `${isExpanded ? '已收起' : '已展开'} ${node.name}`
                        : `${isExpanded ? 'Collapsed' : 'Expanded'} ${node.name}`)
                } else {
                    onSelectFile(node.path, node.name)
                    setAnnouncement(locale === 'zh' ? `已选择 ${node.name}` : `Selected ${node.name}`)
                }
                break
            }
        }
    }, [activePath, flatList, indexByPath, parentByPath, forceExpand, focusTreeItem, onToggleExpand, onSelectFile, locale])

    const renderItem = useCallback((index: number, item: FlatTreeNode) => {
        const meta = treeMeta.get(item.node.path)
        return (
            <FileTreeItem
                item={item}
                isSelected={selectedPath === item.node.path}
                tabIndex={item.node.path === activePath ? 0 : -1}
                posInSet={meta?.posInSet ?? index + 1}
                setSize={meta?.setSize ?? flatList.length}
                onToggleExpand={onToggleExpand}
                onSelect={onSelectFile}
                onDoubleClick={onDoubleClickFile}
                onFocusItem={handleFocusItem}
            />
        )
    }, [selectedPath, activePath, treeMeta, flatList.length, onToggleExpand, onSelectFile, onDoubleClickFile, handleFocusItem])

    return (
        <div className="flex h-full flex-col bg-[var(--fb-bg-secondary)]">
            {/* Header */}
            <div className="shrink-0 px-2 pt-2 pb-1 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fb-text-heading)]">
                        {locale === 'zh' ? '资源管理器' : 'Explorer'}
                    </span>
                    <span className="text-[10px] text-[var(--fb-text-muted)]">
                        {totalFiles}F · {totalDirs}D
                    </span>
                </div>
                <label className="flex items-center gap-1.5 rounded bg-[var(--fb-bg-input)] px-2 py-1 border border-transparent focus-within:border-[var(--fb-border-focus)]">
                    <Search className="h-3.5 w-3.5 text-[var(--fb-text-muted)]" />
                    <input
                        type="text"
                        className="w-full bg-transparent text-[12px] text-[var(--fb-text)] outline-none placeholder:text-[var(--fb-text-muted)]"
                        placeholder={locale === 'zh' ? '搜索文件...' : 'Search files...'}
                        value={filter}
                        onChange={(e) => onFilterChange(e.target.value)}
                    />
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer select-none px-1">
                    <input
                        type="checkbox"
                        checked={graphFilterOn}
                        onChange={(e) => onGraphFilterChange(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[var(--fb-indicator)]"
                    />
                    <Filter className="h-3 w-3 text-[var(--fb-text-muted)]" />
                    <span className="text-[11px] text-[var(--fb-text-muted)]">{locale === 'zh' ? '仅图谱文件' : 'Graph files only'}</span>
                </label>
            </div>

            {/* Virtualized tree */}
            <div className="min-h-0 flex-1">
                {flatList.length === 0 ? (
                    <div className="px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                        {locale === 'zh' ? '无匹配文件' : 'No matching files'}
                    </div>
                ) : (
                    <div
                        ref={containerRef}
                        role="tree"
                        aria-label={locale === 'zh' ? '文件树' : 'File tree'}
                        className="h-full outline-none"
                        onKeyDown={handleTreeKeyDown}
                    >
                        <Virtuoso
                            ref={virtuosoRef}
                            data={flatList}
                            itemContent={renderItem}
                            overscan={50}
                            increaseViewportBy={{ top: VIEWPORT_OVERSCAN_PX, bottom: VIEWPORT_OVERSCAN_PX }}
                            rangeChanged={handleRangeChanged}
                            style={{ height: '100%' }}
                            className="scrollbar-thin"
                        />
                    </div>
                )}
            </div>

            {/* 树键盘操作的简短状态播报（不引入 toast） */}
            <div role="status" aria-live="polite" className="sr-only">
                {announcement}
            </div>
        </div>
    )
})
