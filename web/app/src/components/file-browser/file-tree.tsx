import React, { useMemo, useCallback, useState } from 'react'
import { Virtuoso } from 'react-virtuoso'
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

    const renderItem = useCallback((index: number, item: FlatTreeNode) => (
        <FileTreeItem
            item={item}
            isSelected={selectedPath === item.node.path}
            onToggleExpand={onToggleExpand}
            onSelect={onSelectFile}
            onDoubleClick={onDoubleClickFile}
        />
    ), [selectedPath, onToggleExpand, onSelectFile, onDoubleClickFile])

    return (
        <div className="flex h-full flex-col bg-[#252526]">
            {/* Header */}
            <div className="shrink-0 px-2 pt-2 pb-1 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
                        {locale === 'zh' ? '资源管理器' : 'Explorer'}
                    </span>
                    <span className="text-[10px] text-[#858585]">
                        {totalFiles}F · {totalDirs}D
                    </span>
                </div>
                <label className="flex items-center gap-1.5 rounded bg-[#3c3c3c] px-2 py-1 border border-transparent focus-within:border-[#007fd4]">
                    <Search className="h-3.5 w-3.5 text-[#858585]" />
                    <input
                        type="text"
                        className="w-full bg-transparent text-[12px] text-[#cccccc] outline-none placeholder:text-[#858585]"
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
                        className="h-3.5 w-3.5 rounded accent-[#007fd4]"
                    />
                    <Filter className="h-3 w-3 text-[#858585]" />
                    <span className="text-[11px] text-[#858585]">{locale === 'zh' ? '仅图谱文件' : 'Graph files only'}</span>
                </label>
            </div>

            {/* Virtualized tree */}
            <div className="min-h-0 flex-1">
                {flatList.length === 0 ? (
                    <div className="px-3 py-4 text-[12px] text-[#858585]">
                        {locale === 'zh' ? '无匹配文件' : 'No matching files'}
                    </div>
                ) : (
                    <Virtuoso
                        data={flatList}
                        itemContent={renderItem}
                        overscan={50}
                        style={{ height: '100%' }}
                        className="scrollbar-thin"
                    />
                )}
            </div>
        </div>
    )
})
