'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, FileText, Folder, FolderOpen, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { KGNode } from '../../_lib/types'
import { type FileEntry, buildFileTree } from '../../_lib/buildFileTree'

interface FileTreeProps {
    nodes: KGNode[]
    selectedNodeId: string | null
    onSelectFile: (entry: FileEntry) => void
    locale: string
}

/**
 * Files Tab：根据当前图的全量节点派生文件树。
 * - 自动展开根目录第一层
 * - 文件叶子点击：触发 onSelectFile（调用方决定是定位节点还是打开 CodeViewer）
 * - 顶部内置 search filter
 */
export function FileTree({ nodes, selectedNodeId, onSelectFile, locale }: FileTreeProps) {
    const tree = useMemo(() => buildFileTree(nodes), [nodes])
    const [query, setQuery] = useState('')
    const isZh = locale === 'zh'

    const filtered = useMemo(() => {
        if (!query.trim()) return tree
        const q = query.trim().toLowerCase()
        const filter = (entries: FileEntry[]): FileEntry[] => {
            const out: FileEntry[] = []
            for (const e of entries) {
                if (e.type === 'file') {
                    if (e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q)) {
                        out.push(e)
                    }
                } else {
                    const children = filter(e.children)
                    if (children.length > 0 || e.name.toLowerCase().includes(q)) {
                        out.push({ ...e, children })
                    }
                }
            }
            return out
        }
        return filter(tree)
    }, [tree, query])

    if (tree.length === 0) {
        return (
            <div className="p-4 text-xs text-muted-foreground">
                {isZh ? '当前图谱节点尚未派生出可浏览的文件 / 包路径。' : 'No browsable file or package paths available.'}
            </div>
        )
    }

    return (
        <div className="flex flex-1 flex-col">
            <div className="shrink-0 border-b border-border/40 p-3">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={isZh ? '过滤文件…' : 'Filter files…'}
                        className="w-full rounded-md border border-border/40 bg-background/30 py-1.5 pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
                    />
                </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
                {filtered.map((entry) => (
                    <TreeNode
                        key={entry.path}
                        entry={entry}
                        depth={0}
                        defaultOpen
                        selectedNodeId={selectedNodeId}
                        onSelectFile={onSelectFile}
                    />
                ))}
            </div>
        </div>
    )
}

function TreeNode({
    entry, depth, defaultOpen = false, selectedNodeId, onSelectFile,
}: {
    entry: FileEntry
    depth: number
    defaultOpen?: boolean
    selectedNodeId: string | null
    onSelectFile: (entry: FileEntry) => void
}) {
    const [open, setOpen] = useState(defaultOpen)
    const isSelected = entry.type === 'file' && entry.nodeId === selectedNodeId

    if (entry.type === 'folder') {
        return (
            <div>
                <button
                    type="button"
                    onClick={() => setOpen(!open)}
                    className="flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                    style={{ paddingLeft: `${depth * 12 + 4}px` }}
                >
                    {open ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
                    {open
                        ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                        : <Folder className="h-3.5 w-3.5 shrink-0 text-primary/70" />}
                    <span className="truncate font-medium">{entry.name}</span>
                </button>
                {open && entry.children.map((child) => (
                    <TreeNode
                        key={child.path}
                        entry={child}
                        depth={depth + 1}
                        selectedNodeId={selectedNodeId}
                        onSelectFile={onSelectFile}
                    />
                ))}
            </div>
        )
    }

    return (
        <button
            type="button"
            onClick={() => onSelectFile(entry)}
            className={cn(
                'flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left text-xs transition-colors',
                isSelected
                    ? 'bg-primary/15 text-foreground'
                    : 'text-foreground/85 hover:bg-muted/40',
            )}
            style={{ paddingLeft: `${depth * 12 + 4 + 14}px` }}
            title={entry.path}
        >
            <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{entry.name}</span>
        </button>
    )
}
