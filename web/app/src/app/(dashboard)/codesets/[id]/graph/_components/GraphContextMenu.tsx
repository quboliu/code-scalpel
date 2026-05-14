'use client'

import { Expand, Shrink, Crosshair, GitBranch, EyeOff, ArrowUpRight, ArrowDownRight, Zap, Layers, BookOpen, FileEdit, MapPin, Flag, Star, StarOff } from 'lucide-react'
import type { KGNode } from '../_lib/types'

export type AnalysisAction =
    | { type: 'callers'; nodeId: string }
    | { type: 'callees'; nodeId: string }
    | { type: 'impact'; nodeId: string }
    | { type: 'implementations'; nodeId: string }
    | { type: 'interfacesOf'; nodeId: string }
    | { type: 'fieldAccess'; nodeId: string }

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
    onAnalysis?: (action: AnalysisAction) => void
    /** "导航规划" 入口（M3）；可选，未传则不显示 */
    onSetOrigin?: (nodeId: string) => void
    onSetDestination?: (nodeId: string) => void
    /** "收藏书签" 入口（M4）；可选 */
    isBookmarked?: boolean
    onAddBookmark?: (nodeId: string) => void
    onRemoveBookmark?: (nodeId: string) => void
    locale: string
}

export function GraphContextMenu({
    x, y, nodeId, node, isExpanded,
    onExpand, onCollapse, onFocus, onViewCFG, onHide, onClose,
    onAnalysis,
    onSetOrigin, onSetDestination,
    isBookmarked, onAddBookmark, onRemoveBookmark,
    locale,
}: GraphContextMenuProps) {
    const isFuncOrMethod = node?.type === 'Function' || node?.type === 'Method'
    const isInterface = node?.type === 'Interface'
    const isStructOrClass = node?.type === 'Struct' || node?.type === 'Class'
    const isField = node?.type === 'Field'
    const zh = locale === 'zh'

    const hasAnalysis = onAnalysis && (isFuncOrMethod || isInterface || isStructOrClass || isField)
    // 导航：仅 Function/Method 节点是 CALLS 链上的"地点"，其他类型不能用作起点/终点
    const hasNav = (onSetOrigin || onSetDestination) && isFuncOrMethod
    // 书签：所有节点都可收藏（Package/File/Function 都是常用入口）
    const hasBookmark = (onAddBookmark || onRemoveBookmark) && !!node

    return (
        <div
            className="absolute z-30 min-w-[180px] rounded-lg border bg-card shadow-lg py-1"
            style={{ left: x, top: y }}
            onClick={onClose}
        >
            {/* Graph operations */}
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                onClick={onExpand}
            >
                <Expand className="h-3.5 w-3.5 text-muted-foreground" />
                {zh ? '展开邻居' : 'Expand Neighbors'}
            </button>
            {isExpanded && (
                <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                    onClick={onCollapse}
                >
                    <Shrink className="h-3.5 w-3.5 text-muted-foreground" />
                    {zh ? '折叠' : 'Collapse'}
                </button>
            )}
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                onClick={onFocus}
            >
                <Crosshair className="h-3.5 w-3.5 text-muted-foreground" />
                {zh ? '聚焦' : 'Focus'}
            </button>
            {isFuncOrMethod && typeof node?.raw?.id === 'string' && (
                <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                    onClick={onViewCFG}
                >
                    <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                    {zh ? '查看 CFG' : 'View CFG'}
                </button>
            )}

            {/* Analysis section */}
            {hasAnalysis && (
                <>
                    <div className="my-1 border-t" />
                    <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        {zh ? '分析' : 'Analysis'}
                    </div>

                    {isFuncOrMethod && (
                        <>
                            <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                onClick={() => onAnalysis?.({ type: 'callers', nodeId })}
                            >
                                <ArrowDownRight className="h-3.5 w-3.5 text-blue-500" />
                                {zh ? '上游调用者' : 'Show Callers'}
                            </button>
                            <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                onClick={() => onAnalysis?.({ type: 'callees', nodeId })}
                            >
                                <ArrowUpRight className="h-3.5 w-3.5 text-green-500" />
                                {zh ? '下游被调用' : 'Show Callees'}
                            </button>
                            <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                onClick={() => onAnalysis?.({ type: 'impact', nodeId })}
                            >
                                <Zap className="h-3.5 w-3.5 text-amber-500" />
                                {zh ? '影响面分析' : 'Impact Analysis'}
                            </button>
                        </>
                    )}

                    {isInterface && (
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                            onClick={() => onAnalysis?.({ type: 'implementations', nodeId })}
                        >
                            <Layers className="h-3.5 w-3.5 text-purple-500" />
                            {zh ? '查看实现' : 'Implementations'}
                        </button>
                    )}

                    {isStructOrClass && (
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                            onClick={() => onAnalysis?.({ type: 'interfacesOf', nodeId })}
                        >
                            <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                            {zh ? '实现的接口' : 'Interfaces Of'}
                        </button>
                    )}

                    {isField && (
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                            onClick={() => onAnalysis?.({ type: 'fieldAccess', nodeId })}
                        >
                            <FileEdit className="h-3.5 w-3.5 text-orange-500" />
                            {zh ? '字段读写' : 'Field Access'}
                        </button>
                    )}
                </>
            )}

            {/* Navigation section（M3 导航规划入口） */}
            {hasNav && (
                <>
                    <div className="my-1 border-t" />
                    <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        {zh ? '导航' : 'Navigation'}
                    </div>
                    {onSetOrigin && (
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                            onClick={() => onSetOrigin(nodeId)}
                        >
                            <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                            {zh ? '设为起点' : 'Set as Origin'}
                        </button>
                    )}
                    {onSetDestination && (
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                            onClick={() => onSetDestination(nodeId)}
                        >
                            <Flag className="h-3.5 w-3.5 text-rose-500" />
                            {zh ? '设为终点' : 'Set as Destination'}
                        </button>
                    )}
                </>
            )}

            {/* Bookmark section（M4 收藏书签） */}
            {hasBookmark && (
                <>
                    <div className="my-1 border-t" />
                    {isBookmarked
                        ? (
                            <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                onClick={() => onRemoveBookmark?.(nodeId)}
                            >
                                <StarOff className="h-3.5 w-3.5 text-muted-foreground" />
                                {zh ? '取消收藏' : 'Remove Bookmark'}
                            </button>
                        )
                        : (
                            <button
                                type="button"
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                onClick={() => onAddBookmark?.(nodeId)}
                            >
                                <Star className="h-3.5 w-3.5 text-amber-500" />
                                {zh ? '添加到书签' : 'Add to Bookmarks'}
                            </button>
                        )}
                </>
            )}

            <div className="my-1 border-t" />
            <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-destructive hover:bg-muted transition-colors"
                onClick={onHide}
            >
                <EyeOff className="h-3.5 w-3.5" />
                {zh ? '隐藏节点' : 'Hide Node'}
            </button>
        </div>
    )
}
