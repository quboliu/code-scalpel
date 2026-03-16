'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, Expand, Shrink, Crosshair, GitBranch, EyeOff, X, Flame } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { type NodeDetail, type DrilldownRequest, type KGNode, getNodeTypeStyle, shortenLabel } from '../_lib/types'
import type { ProfileHotspotEntry } from '@/lib/api'

type NodeDetailPanelProps = {
    detail: NodeDetail | null
    activeInsight: DrilldownRequest | null
    drilldownData: any
    drilldownLoading: boolean
    heatMode: boolean
    heatMap: Map<string, ProfileHotspotEntry>
    cfgLoading: boolean
    graphExpandedNodes: Set<string>
    onClose: () => void
    onExpandNode: () => void
    onCollapseNode: () => void
    onFocusNode: () => void
    onViewCFG: () => void
    onHideNode: () => void
    onShowNode: (id: string, expand: boolean) => void
    onShowNodeDetail: (id: string) => void
    onHighlightNode: (id: string) => void
    getNodeLabel: (id: string) => string
    t: (key: string, params?: Record<string, any>) => string
    locale: string
}

export function NodeDetailPanel({
    detail,
    activeInsight,
    drilldownData,
    drilldownLoading,
    heatMode,
    heatMap,
    cfgLoading,
    graphExpandedNodes,
    onClose,
    onExpandNode,
    onCollapseNode,
    onFocusNode,
    onViewCFG,
    onHideNode,
    onShowNode,
    onShowNodeDetail,
    onHighlightNode,
    getNodeLabel,
    t,
    locale,
}: NodeDetailPanelProps) {
    const [actionsExpanded, setActionsExpanded] = useState(false)

    return (
        <aside className="w-[320px] shrink-0 overflow-y-auto border-l bg-card p-4">
            <div className="relative">
                <button
                    type="button"
                    className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground hover:border-destructive"
                    onClick={onClose}
                >
                    <X className="h-3.5 w-3.5" />
                </button>
                {activeInsight ? (
                    <DrilldownView
                        drilldownData={drilldownData}
                        drilldownLoading={drilldownLoading}
                        onShowNode={onShowNode}
                        onShowNodeDetail={onShowNodeDetail}
                        t={t}
                    />
                ) : detail ? (
                    <NodeView
                        detail={detail}
                        heatMode={heatMode}
                        heatMap={heatMap}
                        cfgLoading={cfgLoading}
                        actionsExpanded={actionsExpanded}
                        isExpanded={graphExpandedNodes.has(detail.node.id)}
                        onToggleActions={() => setActionsExpanded(!actionsExpanded)}
                        onExpandNode={onExpandNode}
                        onCollapseNode={onCollapseNode}
                        onFocusNode={onFocusNode}
                        onViewCFG={onViewCFG}
                        onHideNode={onHideNode}
                        onShowNode={onShowNode}
                        onHighlightNode={onHighlightNode}
                        getNodeLabel={getNodeLabel}
                        t={t}
                        locale={locale}
                    />
                ) : null}
            </div>
        </aside>
    )
}

function DrilldownView({ drilldownData, drilldownLoading, onShowNode, onShowNodeDetail, t }: {
    drilldownData: any
    drilldownLoading: boolean
    onShowNode: (id: string, expand: boolean) => void
    onShowNodeDetail: (id: string) => void
    t: (key: string, params?: Record<string, any>) => string
}) {
    return (
        <div>
            <h3 className="pr-8 text-sm font-semibold text-foreground break-all">{drilldownData?.title || t('graph.insights.drilldownLoading')}</h3>
            {drilldownData?.subtitle && (
                <p className="mt-1 text-xs text-muted-foreground">{drilldownData.subtitle}</p>
            )}
            {drilldownLoading && (
                <p className="mt-2 text-xs text-muted-foreground">{t('graph.insights.drilldownLoading')}</p>
            )}
            {drilldownData && (
                <div className="mt-3 space-y-3">
                    <EdgeList
                        title={t('graph.insights.outgoingView')}
                        items={drilldownData.outgoing}
                        prefix="->"
                        onClickItem={(item) => { if (item.id) { onShowNode(item.id, true); onShowNodeDetail(item.id) } }}
                    />
                    <EdgeList
                        title={t('graph.insights.incomingView')}
                        items={drilldownData.incoming}
                        prefix="<-"
                        onClickItem={(item) => { if (item.id) { onShowNode(item.id, true); onShowNodeDetail(item.id) } }}
                    />
                </div>
            )}
        </div>
    )
}

function EdgeList({ title, items, prefix, onClickItem }: {
    title: string
    items: any[]
    prefix: string
    onClickItem: (item: any) => void
}) {
    return (
        <div>
            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h4>
            {items.map((item) => (
                <button
                    key={`${prefix}-${item.id || item.qualified_name || item.name}`}
                    type="button"
                    className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                    onClick={() => onClickItem(item)}
                >
                    <span className="text-primary font-medium shrink-0">{prefix === '->' ? '->' : '<-'}</span>
                    <span className="flex-1 min-w-0 truncate text-foreground">{item.qualified_name || item.name}</span>
                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.calls}</Badge>
                </button>
            ))}
        </div>
    )
}

function NodeView({ detail, heatMode, heatMap, cfgLoading, actionsExpanded, isExpanded, onToggleActions, onExpandNode, onCollapseNode, onFocusNode, onViewCFG, onHideNode, onShowNode, onHighlightNode, getNodeLabel, t, locale }: {
    detail: NodeDetail
    heatMode: boolean
    heatMap: Map<string, ProfileHotspotEntry>
    cfgLoading: boolean
    actionsExpanded: boolean
    isExpanded: boolean
    onToggleActions: () => void
    onExpandNode: () => void
    onCollapseNode: () => void
    onFocusNode: () => void
    onViewCFG: () => void
    onHideNode: () => void
    onShowNode: (id: string, expand: boolean) => void
    onHighlightNode: (id: string) => void
    getNodeLabel: (id: string) => string
    t: (key: string, params?: Record<string, any>) => string
    locale: string
}) {
    const heatEntry = heatMode
        ? (heatMap.get(detail.node.label) || (detail.node.raw?.qualified_name ? heatMap.get(detail.node.raw.qualified_name as string) : undefined))
        : undefined

    return (
        <div>
            <h3 className="pr-8 text-sm font-semibold text-foreground break-all">{detail.node.displayLabel || t('graph.detail.defaultTitle')}</h3>
            {detail.node.label !== detail.node.displayLabel && (
                <div className="mt-2 flex gap-2 border-b py-2 text-xs">
                    <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.fullName')}</span>
                    <span className="flex-1 text-foreground break-all">{detail.node.label}</span>
                </div>
            )}
            <div className="flex gap-2 border-b py-2 text-xs">
                <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.package')}</span>
                <span className="flex-1 text-foreground break-all">{detail.node.package}</span>
            </div>
            <div className="flex gap-2 border-b py-2 text-xs">
                <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.type')}</span>
                <span className="flex-1">
                    <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: getNodeTypeStyle(detail.node.type).color }}
                    >
                        {detail.node.type || t('common.unknown')}
                    </span>
                </span>
            </div>
            <div className="flex gap-2 border-b py-2 text-xs">
                <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.calls')}</span>
                <span className="flex-1 text-foreground">{detail.outEdges.length}</span>
            </div>
            <div className="flex gap-2 border-b py-2 text-xs">
                <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.calledBy')}</span>
                <span className="flex-1 text-foreground">{detail.inEdges.length}</span>
            </div>

            <div className="mt-3 rounded-lg border">
                <button
                    type="button"
                    className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 transition-colors"
                    onClick={onToggleActions}
                >
                    <span>{locale === 'zh' ? '操作' : 'Actions'}</span>
                    {actionsExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
                {actionsExpanded && (
                    <div className="border-t px-2 py-1.5 space-y-0.5">
                        <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors" onClick={onExpandNode}>
                            <Expand className="h-3.5 w-3.5 text-muted-foreground" />
                            {locale === 'zh' ? '展开邻居' : 'Expand Neighbors'}
                        </button>
                        {isExpanded && (
                            <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors" onClick={onCollapseNode}>
                                <Shrink className="h-3.5 w-3.5 text-muted-foreground" />
                                {locale === 'zh' ? '折叠' : 'Collapse'}
                            </button>
                        )}
                        <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors" onClick={onFocusNode}>
                            <Crosshair className="h-3.5 w-3.5 text-muted-foreground" />
                            {locale === 'zh' ? '聚焦' : 'Focus'}
                        </button>
                        {(detail.node.type === 'Function' || detail.node.type === 'Method') && typeof detail.node.raw?.id === 'string' && (
                            <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors" onClick={onViewCFG} disabled={cfgLoading}>
                                <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                                {cfgLoading ? (locale === 'zh' ? '加载 CFG...' : 'Loading CFG...') : (locale === 'zh' ? '查看 CFG' : 'View CFG')}
                            </button>
                        )}
                        <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-destructive hover:bg-muted transition-colors" onClick={onHideNode}>
                            <EyeOff className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '隐藏节点' : 'Hide Node'}
                        </button>
                    </div>
                )}
            </div>

            {heatEntry && (
                <div className="mt-2 rounded-md border border-orange-200 bg-orange-50 p-2">
                    <div className="flex items-center gap-1.5 mb-1">
                        <Flame className="h-3 w-3 text-orange-500" />
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-600">{locale === 'zh' ? '性能热点' : 'Performance'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                        <span className="text-muted-foreground">Flat:</span>
                        <span className="font-mono font-medium">{heatEntry.flat_samples.toLocaleString()} ({heatEntry.flat_percent.toFixed(1)}%)</span>
                        <span className="text-muted-foreground">Cum:</span>
                        <span className="font-mono font-medium">{heatEntry.cum_samples.toLocaleString()} ({heatEntry.cum_percent.toFixed(1)}%)</span>
                    </div>
                </div>
            )}

            {detail.outEdges.length > 0 && (
                <div className="mt-3">
                    <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.detail.outgoing', { count: detail.outEdges.length })}</h4>
                    {detail.outEdges.slice(0, 10).map((edge) => (
                        <button
                            key={`${edge.source}-${edge.target}`}
                            type="button"
                            className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                            onClick={() => onShowNode(edge.target, true)}
                        >
                            <span className="text-primary font-medium shrink-0">-&gt;</span>
                            <span className="flex-1 min-w-0 truncate text-foreground">{shortenLabel(getNodeLabel(edge.target))}</span>
                        </button>
                    ))}
                </div>
            )}

            {detail.inEdges.length > 0 && (
                <div className="mt-3">
                    <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.detail.incoming', { count: detail.inEdges.length })}</h4>
                    {detail.inEdges.slice(0, 10).map((edge) => (
                        <button
                            key={`${edge.source}-${edge.target}`}
                            type="button"
                            className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                            onClick={() => onShowNode(edge.source, true)}
                        >
                            <span className="text-primary font-medium shrink-0">&lt;-</span>
                            <span className="flex-1 min-w-0 truncate text-foreground">{shortenLabel(getNodeLabel(edge.source))}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
