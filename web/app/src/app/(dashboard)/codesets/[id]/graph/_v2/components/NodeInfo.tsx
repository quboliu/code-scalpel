'use client'

import { useState } from 'react'
import {
    ChevronDown, ChevronRight, Expand, Shrink, Crosshair, GitBranch,
    EyeOff, Flame, FileCode, X, Star, Microscope,
} from 'lucide-react'
import type { AnalysisKind } from '../lib/analysisAdapter'
import { type NodeDetail, getNodeTypeStyle, shortenLabel } from '../lib/types'
import type { ProfileHotspotEntry } from '@/lib/api'
import { getNodeFilePath } from '../lib/buildFileTree'

interface NodeInfoProps {
    detail: NodeDetail
    isExpandedInGraph: boolean
    heatMode: boolean
    heatMap: Map<string, ProfileHotspotEntry>
    cfgLoading: boolean
    onClose: () => void
    onExpandNode: () => void
    onCollapseNode: () => void
    onFocusNode: () => void
    onViewCFG: () => void
    onHideNode: () => void
    onShowNode: (id: string, expand: boolean) => void
    onViewSource?: (filePath: string) => void
    /** B2：节点是否已收藏（按 qualified_name 比对）。undefined 表示功能未启用，不显示 Star 按钮。 */
    isBookmarked?: boolean
    onToggleBookmark?: () => void
    /** B3：触发某种 analysis；callback 内部由 page 调对应 api 并显示 AnalysisPanel */
    onRunAnalysis?: (kind: AnalysisKind) => void
    getNodeLabel: (id: string) => string
    t: (key: string, params?: Record<string, any>) => string
    locale: string
}

/**
 * 单一节点的详情视图，作为 Info Tab 的"选中节点"状态。
 * 替代旧 NodeDetailPanel —— 信息层级与原型 NodeInfo.tsx 一致：
 *   衬线标题 + 类型徽章 + 元信息折叠 + 操作折叠 + in/out 边列表
 */
export function NodeInfo({
    detail,
    isExpandedInGraph,
    heatMode,
    heatMap,
    cfgLoading,
    onClose,
    onExpandNode,
    onCollapseNode,
    onFocusNode,
    onViewCFG,
    onHideNode,
    onShowNode,
    onViewSource,
    isBookmarked,
    onToggleBookmark,
    onRunAnalysis,
    getNodeLabel,
    t,
    locale,
}: NodeInfoProps) {
    const [actionsOpen, setActionsOpen] = useState(false)
    const [metaOpen, setMetaOpen] = useState(true)
    const node = detail.node
    const filePath = getNodeFilePath(node)
    const typeStyle = getNodeTypeStyle(node.type)
    const isZh = locale === 'zh'

    const heatEntry = heatMode
        ? (heatMap.get(node.label)
            || (node.raw?.qualified_name ? heatMap.get(node.raw.qualified_name as string) : undefined))
        : undefined

    return (
        <div className="flex flex-col gap-3 p-4">
            <header className="relative">
                <div className="absolute right-0 top-0 flex items-center gap-0.5">
                    {onToggleBookmark && (
                        <button
                            type="button"
                            aria-label={isBookmarked ? (isZh ? '取消收藏' : 'Remove bookmark') : (isZh ? '收藏节点' : 'Bookmark node')}
                            title={isBookmarked ? (isZh ? '取消收藏' : 'Remove bookmark') : (isZh ? '收藏节点' : 'Bookmark node')}
                            onClick={onToggleBookmark}
                            className={isBookmarked
                                ? 'flex h-6 w-6 items-center justify-center rounded-md text-amber-500 transition-colors hover:bg-muted'
                                : 'flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-amber-500'
                            }
                        >
                            <Star className="h-3.5 w-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
                        </button>
                    )}
                    <button
                        type="button"
                        aria-label={isZh ? '关闭' : 'Close'}
                        onClick={onClose}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>

                <div className="mb-1.5 flex items-center gap-2">
                    <span
                        className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: typeStyle.color, background: `${typeStyle.color}22`, border: `1px solid ${typeStyle.color}55` }}
                    >
                        {node.type || (isZh ? '未知' : 'unknown')}
                    </span>
                </div>

                <h3 className="pr-16 font-serif text-xl leading-tight text-foreground break-all">
                    {node.displayLabel || t('graph.detail.defaultTitle')}
                </h3>
                {node.label !== node.displayLabel && (
                    <p className="mt-0.5 text-[11px] text-muted-foreground font-mono break-all">{node.label}</p>
                )}
                {filePath && (
                    <p className="mt-0.5 text-[11px] text-muted-foreground/80 font-mono break-all">{filePath}</p>
                )}
            </header>

            <CollapsibleSection
                open={metaOpen}
                onToggle={() => setMetaOpen(!metaOpen)}
                title={isZh ? '元信息' : 'Meta'}
            >
                <KV label={t('graph.detail.package')} value={node.package} />
                <KV label={t('graph.detail.calls')} value={String(detail.outEdges.length)} />
                <KV label={t('graph.detail.calledBy')} value={String(detail.inEdges.length)} />
            </CollapsibleSection>

            <div className="flex flex-wrap gap-1.5">
                {filePath && onViewSource && (
                    <ActionButton
                        icon={<FileCode className="h-3 w-3" />}
                        onClick={() => onViewSource(filePath)}
                    >{isZh ? '查看源码' : 'View Source'}</ActionButton>
                )}
                <ActionButton icon={<Crosshair className="h-3 w-3" />} onClick={onFocusNode}>
                    {isZh ? '聚焦' : 'Focus'}
                </ActionButton>
                <ActionButton
                    icon={isExpandedInGraph ? <Shrink className="h-3 w-3" /> : <Expand className="h-3 w-3" />}
                    onClick={isExpandedInGraph ? onCollapseNode : onExpandNode}
                >
                    {isExpandedInGraph ? (isZh ? '折叠' : 'Collapse') : (isZh ? '展开邻居' : 'Expand')}
                </ActionButton>
            </div>

            <CollapsibleSection
                open={actionsOpen}
                onToggle={() => setActionsOpen(!actionsOpen)}
                title={isZh ? '更多操作' : 'More'}
            >
                {(node.type === 'Function' || node.type === 'Method') && typeof node.raw?.id === 'string' && (
                    <button
                        type="button"
                        onClick={onViewCFG}
                        disabled={cfgLoading}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                    >
                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                        {cfgLoading ? (isZh ? '加载 CFG...' : 'Loading CFG...') : (isZh ? '查看 CFG' : 'View CFG')}
                    </button>
                )}
                <button
                    type="button"
                    onClick={onHideNode}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-destructive transition-colors hover:bg-muted"
                >
                    <EyeOff className="h-3.5 w-3.5" />
                    {isZh ? '隐藏节点' : 'Hide Node'}
                </button>
            </CollapsibleSection>

            {/* B3: 深入分析（6 种 Analysis）—— 按 node.type 显示相关项 */}
            {onRunAnalysis && (
                <AnalysisSection nodeType={node.type} onRun={onRunAnalysis} locale={locale} />
            )}

            {heatEntry && (
                <section className="rounded-md border border-orange-500/30 bg-orange-500/5 p-2">
                    <div className="mb-1 flex items-center gap-1.5">
                        <Flame className="h-3 w-3 text-orange-400" />
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-400">
                            {isZh ? '性能热点' : 'Performance Hotspot'}
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                        <span className="text-muted-foreground">Flat:</span>
                        <span className="font-mono font-medium text-foreground">
                            {heatEntry.flat_samples.toLocaleString()} ({heatEntry.flat_percent.toFixed(1)}%)
                        </span>
                        <span className="text-muted-foreground">Cum:</span>
                        <span className="font-mono font-medium text-foreground">
                            {heatEntry.cum_samples.toLocaleString()} ({heatEntry.cum_percent.toFixed(1)}%)
                        </span>
                    </div>
                </section>
            )}

            {detail.outEdges.length > 0 && (
                <EdgeList
                    title={t('graph.detail.outgoing', { count: detail.outEdges.length })}
                    items={detail.outEdges}
                    direction="out"
                    getLabel={getNodeLabel}
                    onClick={(id) => onShowNode(id, true)}
                />
            )}
            {detail.inEdges.length > 0 && (
                <EdgeList
                    title={t('graph.detail.incoming', { count: detail.inEdges.length })}
                    items={detail.inEdges}
                    direction="in"
                    getLabel={getNodeLabel}
                    onClick={(id) => onShowNode(id, true)}
                />
            )}
        </div>
    )
}

function CollapsibleSection({
    open, onToggle, title, children,
}: {
    open: boolean
    onToggle: () => void
    title: string
    children: React.ReactNode
}) {
    return (
        <section className="rounded-lg border border-border/40 bg-background/30">
            <button
                type="button"
                onClick={onToggle}
                className="flex w-full items-center justify-between px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:bg-muted/40"
            >
                <span>{title}</span>
                {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            {open && <div className="border-t border-border/40 px-3 py-2 space-y-1">{children}</div>}
        </section>
    )
}

function KV({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex gap-2 text-xs">
            <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
            <span className="flex-1 break-all text-foreground">{value}</span>
        </div>
    )
}

function ActionButton({
    icon, onClick, children,
}: {
    icon: React.ReactNode
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="inline-flex items-center gap-1 rounded-md border border-border/40 bg-background/30 px-2 py-1 text-[11px] text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10"
        >
            {icon}
            {children}
        </button>
    )
}

function EdgeList({
    title, items, direction, getLabel, onClick,
}: {
    title: string
    items: { source: string; target: string; label: string }[]
    direction: 'in' | 'out'
    getLabel: (id: string) => string
    onClick: (id: string) => void
}) {
    return (
        <section>
            <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{title}</h4>
            <div className="space-y-1">
                {items.slice(0, 12).map((edge) => {
                    const otherId = direction === 'out' ? edge.target : edge.source
                    return (
                        <button
                            key={`${edge.source}-${edge.target}-${edge.label}`}
                            type="button"
                            onClick={() => onClick(otherId)}
                            className="flex w-full items-center gap-2 rounded-md border border-border/40 bg-background/20 px-2 py-1.5 text-left text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
                        >
                            <span className="text-primary font-mono shrink-0">{direction === 'out' ? '→' : '←'}</span>
                            <span className="flex-1 min-w-0 truncate text-foreground">{shortenLabel(getLabel(otherId))}</span>
                            <span className="text-[9px] text-muted-foreground/70 font-mono">{edge.label}</span>
                        </button>
                    )
                })}
                {items.length > 12 && (
                    <p className="px-2 text-[10px] text-muted-foreground/70">… +{items.length - 12} more</p>
                )}
            </div>
        </section>
    )
}

/** B3：根据 node.type 显示可用的 analysis 按钮组。
 *  - Function/Method: callers / callees / impact
 *  - Interface: implementations
 *  - Class/Struct/TypeAlias: interfacesOf / impact
 *  - Field/Variable: fieldAccess / impact
 *  - 其他: 仅 impact
 */
function AnalysisSection({ nodeType, onRun, locale }: { nodeType?: string; onRun: (k: AnalysisKind) => void; locale: string }) {
    const [open, setOpen] = useState(false)
    const isZh = locale === 'zh'
    const t = (nodeType || '').toLowerCase()
    const items: { kind: AnalysisKind; label: string }[] = []
    if (t === 'function' || t === 'method') {
        items.push({ kind: 'callers', label: isZh ? '调用者' : 'Callers' })
        items.push({ kind: 'callees', label: isZh ? '被调用者' : 'Callees' })
        items.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else if (t === 'interface') {
        items.push({ kind: 'implementations', label: isZh ? '实现者' : 'Implementations' })
        items.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else if (t === 'class' || t === 'struct' || t === 'typealias') {
        items.push({ kind: 'interfacesOf', label: isZh ? '实现的接口' : 'Interfaces' })
        items.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else if (t === 'field' || t === 'variable') {
        items.push({ kind: 'fieldAccess', label: isZh ? '字段访问' : 'Field access' })
        items.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    } else {
        items.push({ kind: 'impact', label: isZh ? '影响范围' : 'Impact' })
    }
    if (items.length === 0) return null
    return (
        <CollapsibleSection
            open={open}
            onToggle={() => setOpen(!open)}
            title={isZh ? '深入分析' : 'Deep analysis'}
        >
            {items.map(it => (
                <button
                    key={it.kind}
                    type="button"
                    onClick={() => onRun(it.kind)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground transition-colors hover:bg-muted"
                >
                    <Microscope className="h-3.5 w-3.5 text-primary/70" />
                    {it.label}
                </button>
            ))}
        </CollapsibleSection>
    )
}
