import React, { useCallback } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { FileIcon } from './file-icon'
import type { FlatTreeNode } from './types'

interface FileTreeItemProps {
    item: FlatTreeNode
    isSelected: boolean
    /** roving tabindex：可见节点中恰有一个为 0，其余 -1（由 FileTree 计算）。 */
    tabIndex: number
    /** 同级位置（1 起）与同级总数，供虚拟列表下的 aria-posinset/aria-setsize。 */
    posInSet: number
    setSize: number
    onToggleExpand: (path: string) => void
    onSelect: (path: string, name: string) => void
    onDoubleClick: (path: string) => void
    /** 鼠标/指针使某行获得焦点时同步 roving tabindex。 */
    onFocusItem: (path: string) => void
}

export const FileTreeItem = React.memo(function FileTreeItem({
    item,
    isSelected,
    tabIndex,
    posInSet,
    setSize,
    onToggleExpand,
    onSelect,
    onDoubleClick,
    onFocusItem,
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

    const handleFocus = useCallback(() => {
        onFocusItem(node.path)
    }, [node.path, onFocusItem])

    // 指针按下即同步 roving tabindex：treeitem 是 div[tabIndex=-1]，
    // 各浏览器不保证 click 前先 focus，仅靠 onFocus 会让 tab stop 滞留在旧行。
    const handlePointerDown = useCallback(() => {
        onFocusItem(node.path)
    }, [node.path, onFocusItem])

    return (
        <div
            role="treeitem"
            aria-level={depth + 1}
            aria-selected={isSelected}
            aria-expanded={isDir ? isExpanded : undefined}
            aria-posinset={posInSet}
            aria-setsize={setSize}
            data-path={node.path}
            tabIndex={tabIndex}
            className={`flex w-full cursor-pointer select-none items-center gap-1.5 py-[3px] text-left text-[13px] leading-[22px] transition-colors outline-none focus:bg-[var(--fb-bg-hover)] ${
                isSelected
                    ? 'bg-[var(--fb-bg-selection)] text-[var(--fb-text-active)]'
                    : 'text-[var(--fb-text)] hover:bg-[var(--fb-bg-hover)]'
            }`}
            style={{ paddingLeft }}
            onPointerDown={handlePointerDown}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            onFocus={handleFocus}
        >
            {isDir ? (
                isExpanded ? <ChevronDown className="h-4 w-4 shrink-0 opacity-70" /> : <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />
            ) : (
                <span className="w-4 shrink-0" />
            )}
            <FileIcon name={node.name} isDir={isDir} isOpen={isDir && isExpanded} className="h-4 w-4 shrink-0" />
            <span className="truncate">{node.name}</span>
        </div>
    )
})
