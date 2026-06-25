import React, { useCallback } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { FileIcon } from './file-icon'
import type { FlatTreeNode } from './types'

interface FileTreeItemProps {
    item: FlatTreeNode
    isSelected: boolean
    onToggleExpand: (path: string) => void
    onSelect: (path: string, name: string) => void
    onDoubleClick: (path: string) => void
}

export const FileTreeItem = React.memo(function FileTreeItem({
    item,
    isSelected,
    onToggleExpand,
    onSelect,
    onDoubleClick,
}: FileTreeItemProps) {
    const { node, depth, isExpanded, isDir } = item
    const paddingLeft = depth * 16 + 8

    const handleClick = useCallback(() => {
        if (isDir) {
            onToggleExpand(node.path)
        } else {
            onSelect(node.path, node.name)
        }
    }, [isDir, node.path, node.name, onToggleExpand, onSelect])

    const handleDoubleClick = useCallback(() => {
        if (!isDir) {
            onDoubleClick(node.path)
        }
    }, [isDir, node.path, onDoubleClick])

    return (
        <button
            type="button"
            className={`flex w-full items-center gap-1.5 py-[3px] text-left text-[13px] leading-[22px] transition-colors outline-none ${
                isSelected
                    ? 'bg-[var(--fb-bg-selection)] text-[var(--fb-text-active)]'
                    : 'text-[var(--fb-text)] hover:bg-[var(--fb-bg-hover)]'
            }`}
            style={{ paddingLeft }}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
        >
            {isDir ? (
                isExpanded ? <ChevronDown className="h-4 w-4 shrink-0 opacity-70" /> : <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />
            ) : (
                <span className="w-4 shrink-0" />
            )}
            <FileIcon name={node.name} isDir={isDir} isOpen={isDir && isExpanded} className="h-4 w-4 shrink-0" />
            <span className="truncate">{node.name}</span>
        </button>
    )
})
