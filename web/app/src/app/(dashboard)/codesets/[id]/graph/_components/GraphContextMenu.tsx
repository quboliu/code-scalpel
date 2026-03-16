'use client'

import { Expand, Shrink, Crosshair, GitBranch, EyeOff } from 'lucide-react'
import type { KGNode } from '../_lib/types'

type GraphContextMenuProps = {
    x: number
    y: number
    nodeId: string
    node: KGNode | undefined
    isExpanded: boolean
    onExpand: () => void
    onCollapse: () => void
    onFocus: () => void
    onViewCFG: () => void
    onHide: () => void
    onClose: () => void
    locale: string
}

export function GraphContextMenu({
    x, y, node, isExpanded,
    onExpand, onCollapse, onFocus, onViewCFG, onHide, onClose,
    locale,
}: GraphContextMenuProps) {
    const isFuncOrMethod = node?.type === 'Function' || node?.type === 'Method'

    return (
        <div
            className="absolute z-30 min-w-[180px] rounded-lg border bg-card shadow-lg py-1"
            style={{ left: x, top: y }}
            onClick={onClose}
        >
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                onClick={onExpand}
            >
                <Expand className="h-3.5 w-3.5 text-muted-foreground" />
                {locale === 'zh' ? '展开邻居' : 'Expand Neighbors'}
            </button>
            {isExpanded && (
                <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                    onClick={onCollapse}
                >
                    <Shrink className="h-3.5 w-3.5 text-muted-foreground" />
                    {locale === 'zh' ? '折叠' : 'Collapse'}
                </button>
            )}
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                onClick={onFocus}
            >
                <Crosshair className="h-3.5 w-3.5 text-muted-foreground" />
                {locale === 'zh' ? '聚焦' : 'Focus'}
            </button>
            {isFuncOrMethod && typeof node?.raw?.id === 'string' && (
                <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                    onClick={onViewCFG}
                >
                    <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                    {locale === 'zh' ? '查看 CFG' : 'View CFG'}
                </button>
            )}
            <div className="my-1 border-t" />
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-destructive hover:bg-muted transition-colors"
                onClick={onHide}
            >
                <EyeOff className="h-3.5 w-3.5" />
                {locale === 'zh' ? '隐藏节点' : 'Hide Node'}
            </button>
        </div>
    )
}
