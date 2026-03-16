'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { type GraphStats, type GraphState, type DrilldownRequest, getNodeTypeStyle, getEdgeTypeStyle } from '../_lib/types'

type GraphStatsSidebarProps = {
    projectId: string
    graphReady: boolean
    stats: GraphStats
    graphState: GraphState
    insightsData: any
    onHighlightNode: (id: string) => void
    onShowNodeDetail: (id: string) => void
    onFocusNode: (id: string) => void
    onOpenInsight: (request: DrilldownRequest) => void
    onSetPackage: (pkg: string) => void
    onShowAndFocusNode: (id: string) => void
    t: (key: string, params?: Record<string, any>) => string
    locale: string
}

export function GraphStatsSidebar({
    projectId,
    graphReady,
    stats,
    graphState,
    insightsData,
    onHighlightNode,
    onShowNodeDetail,
    onFocusNode,
    onOpenInsight,
    onSetPackage,
    onShowAndFocusNode,
    t,
    locale,
}: GraphStatsSidebarProps) {
    const [nodeTableExpanded, setNodeTableExpanded] = useState(false)
    const [edgeTableExpanded, setEdgeTableExpanded] = useState(false)

    return (
        <aside className="w-[280px] shrink-0 overflow-y-auto border-r bg-muted/20 p-3">
            <div className="space-y-3">
                <div className="rounded-lg border bg-card p-3">
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.controls')}</h3>
                    <ul className="space-y-1">
                        <li className="text-xs text-muted-foreground">{t('graph.instructions.singleClick')}</li>
                        <li className="text-xs text-muted-foreground">{t('graph.instructions.rightClick')}</li>
                        <li className="text-xs text-muted-foreground">{t('graph.instructions.doubleClick')}</li>
                        <li className="text-xs text-muted-foreground">{t('graph.instructions.zoom')}</li>
                        <li className="text-xs text-muted-foreground">{t('graph.instructions.drag')}</li>
                    </ul>
                </div>

                {graphReady && (
                    <div className="rounded-lg border bg-card p-3">
                        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {locale === 'zh' ? '当前视图统计' : 'Current View Stats'}
                        </h3>

                        <div className="grid grid-cols-2 gap-1.5 mb-2">
                            {[
                                { label: locale === 'zh' ? '节点' : 'Nodes', value: stats.visibleNodes },
                                { label: locale === 'zh' ? '边' : 'Edges', value: stats.visibleEdges },
                                { label: locale === 'zh' ? '图密度' : 'Density', value: stats.density.toFixed(3) },
                                { label: locale === 'zh' ? '平均度' : 'Avg Degree', value: stats.avgDegree.toFixed(1) },
                                { label: locale === 'zh' ? '孤立节点' : 'Isolated', value: stats.isolatedNodes },
                                { label: locale === 'zh' ? '包数' : 'Packages', value: stats.packageDist.length },
                            ].map((item) => (
                                <div key={item.label} className="rounded-md border bg-muted/30 px-2 py-1.5">
                                    <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</span>
                                    <span className="block text-base font-bold text-foreground">{item.value}</span>
                                </div>
                            ))}
                        </div>

                        {(stats.maxInDegree || stats.maxOutDegree) && (
                            <div className="mb-2 space-y-1 border-t pt-2">
                                {stats.maxOutDegree && stats.maxOutDegree.degree > 0 && (
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-muted-foreground truncate flex-1 mr-1">{locale === 'zh' ? '最大出度' : 'Max Out-Deg'}</span>
                                        <span className="font-medium text-foreground truncate max-w-[120px]" title={stats.maxOutDegree.label}>{stats.maxOutDegree.label}</span>
                                        <Badge variant="secondary" className="ml-1 text-[9px] shrink-0">{stats.maxOutDegree.degree}</Badge>
                                    </div>
                                )}
                                {stats.maxInDegree && stats.maxInDegree.degree > 0 && (
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-muted-foreground truncate flex-1 mr-1">{locale === 'zh' ? '最大入度' : 'Max In-Deg'}</span>
                                        <span className="font-medium text-foreground truncate max-w-[120px]" title={stats.maxInDegree.label}>{stats.maxInDegree.label}</span>
                                        <Badge variant="secondary" className="ml-1 text-[9px] shrink-0">{stats.maxInDegree.degree}</Badge>
                                    </div>
                                )}
                            </div>
                        )}

                        {stats.nodeTypeDist.length > 0 && (
                            <DistributionTable
                                title={locale === 'zh' ? '节点类型分布' : 'Node Types'}
                                items={stats.nodeTypeDist.map(i => ({ key: i.type, color: i.color, count: i.count }))}
                                total={stats.visibleNodes}
                                renderColor={(color) => <span className="inline-block h-2 w-2 rounded-full mr-1" style={{ backgroundColor: color }} />}
                            />
                        )}

                        {stats.edgeTypeDist.length > 0 && (
                            <DistributionTable
                                title={locale === 'zh' ? '边类型分布' : 'Edge Types'}
                                items={stats.edgeTypeDist.map(i => ({ key: i.type, color: i.color, count: i.count }))}
                                total={stats.visibleEdges}
                                renderColor={(color) => <span className="inline-block h-0 w-3 border-t-2 mr-1 align-middle" style={{ borderColor: color }} />}
                            />
                        )}

                        {stats.packageDist.length > 0 && (
                            <div className="border-t pt-2 mb-2">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{locale === 'zh' ? '包分布' : 'Packages'}</span>
                                <table className="w-full text-[11px]">
                                    <tbody>
                                        {stats.packageDist.slice(0, 10).map((item) => (
                                            <tr key={item.name} className="border-b border-dashed last:border-0">
                                                <td className="py-0.5 pr-1 truncate max-w-[140px]" title={item.name}>{item.name}</td>
                                                <td className="py-0.5 text-right font-mono font-medium">{item.count}</td>
                                                <td className="py-0.5 pl-1 text-right text-muted-foreground w-12">
                                                    {stats.visibleNodes > 0 ? ((item.count / stats.visibleNodes) * 100).toFixed(0) : 0}%
                                                </td>
                                            </tr>
                                        ))}
                                        {stats.packageDist.length > 10 && (
                                            <tr><td colSpan={3} className="py-0.5 text-center text-muted-foreground">...{locale === 'zh' ? `还有 ${stats.packageDist.length - 10} 个` : `${stats.packageDist.length - 10} more`}</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <CollapsibleTable
                            title={locale === 'zh' ? `节点列表 (${stats.visibleNodes})` : `Node List (${stats.visibleNodes})`}
                            expanded={nodeTableExpanded}
                            onToggle={() => setNodeTableExpanded(!nodeTableExpanded)}
                        >
                            <table className="w-full text-[10px]">
                                <thead className="sticky top-0 bg-card">
                                    <tr className="border-b text-left text-muted-foreground">
                                        <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '名称' : 'Name'}</th>
                                        <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '类型' : 'Type'}</th>
                                        <th className="py-0.5 font-medium text-right">{locale === 'zh' ? '度' : 'Deg'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {Array.from(graphState.visibleNodes).map((id) => {
                                        const node = graphState.nodeMap.get(id)
                                        if (!node) return null
                                        const outD = (graphState.edgesBySource.get(id) || []).filter(e => graphState.visibleNodes.has(e.target)).length
                                        const inD = (graphState.edgesByTarget.get(id) || []).filter(e => graphState.visibleNodes.has(e.source)).length
                                        return (
                                            <tr key={id} className="border-b border-dashed last:border-0 cursor-pointer hover:bg-muted/50" onClick={() => {
                                                onHighlightNode(id)
                                                onShowNodeDetail(id)
                                                onFocusNode(id)
                                            }}>
                                                <td className="py-0.5 pr-1 truncate max-w-[100px]" title={node.displayLabel}>{node.displayLabel}</td>
                                                <td className="py-0.5 pr-1">
                                                    <span className="inline-block h-1.5 w-1.5 rounded-full mr-0.5" style={{ backgroundColor: getNodeTypeStyle(node.type).color }} />
                                                    <span className="text-muted-foreground">{node.type}</span>
                                                </td>
                                                <td className="py-0.5 text-right font-mono">{inD + outD}</td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </CollapsibleTable>

                        <CollapsibleTable
                            title={locale === 'zh' ? `边列表 (${stats.visibleEdges})` : `Edge List (${stats.visibleEdges})`}
                            expanded={edgeTableExpanded}
                            onToggle={() => setEdgeTableExpanded(!edgeTableExpanded)}
                            className="border-t pt-2"
                        >
                            <table className="w-full text-[10px]">
                                <thead className="sticky top-0 bg-card">
                                    <tr className="border-b text-left text-muted-foreground">
                                        <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '源' : 'Source'}</th>
                                        <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '类型' : 'Type'}</th>
                                        <th className="py-0.5 font-medium">{locale === 'zh' ? '目标' : 'Target'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {graphState.allEdges
                                        .filter(e => graphState.visibleNodes.has(e.source) && graphState.visibleNodes.has(e.target))
                                        .slice(0, 200)
                                        .map((edge, i) => {
                                            const srcNode = graphState.nodeMap.get(edge.source)
                                            const tgtNode = graphState.nodeMap.get(edge.target)
                                            return (
                                                <tr key={`${edge.source}-${edge.target}-${edge.label}-${i}`} className="border-b border-dashed last:border-0">
                                                    <td className="py-0.5 pr-1 truncate max-w-[80px]" title={srcNode?.displayLabel}>{srcNode?.displayLabel || edge.source}</td>
                                                    <td className="py-0.5 pr-1">
                                                        <span className="inline-block h-0 w-2 border-t mr-0.5 align-middle" style={{ borderColor: getEdgeTypeStyle(edge.label).color }} />
                                                        <span className="text-muted-foreground">{edge.label}</span>
                                                    </td>
                                                    <td className="py-0.5 truncate max-w-[80px]" title={tgtNode?.displayLabel}>{tgtNode?.displayLabel || edge.target}</td>
                                                </tr>
                                            )
                                        })}
                                </tbody>
                            </table>
                        </CollapsibleTable>
                    </div>
                )}

                <div className="rounded-lg border bg-card p-3">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.title')}</h3>
                        <Link href={`/codesets/${projectId}/graph/catalog`} className="text-[11px] text-primary hover:underline">{locale === 'zh' ? '查看完整目录' : 'Full Catalog'}</Link>
                    </div>
                    {insightsData ? (
                        <InsightsContent
                            insightsData={insightsData}
                            onOpenInsight={onOpenInsight}
                            onSetPackage={onSetPackage}
                            onShowAndFocusNode={onShowAndFocusNode}
                            t={t}
                            locale={locale}
                        />
                    ) : (
                        <p className="text-xs text-muted-foreground">{t('graph.insights.loading')}</p>
                    )}
                </div>
            </div>
        </aside>
    )
}

function DistributionTable({ title, items, total, renderColor }: {
    title: string
    items: { key: string; color: string; count: number }[]
    total: number
    renderColor: (color: string) => React.ReactNode
}) {
    return (
        <div className="border-t pt-2 mb-2">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{title}</span>
            <table className="w-full text-[11px]">
                <tbody>
                    {items.map((item) => (
                        <tr key={item.key} className="border-b border-dashed last:border-0">
                            <td className="py-0.5 pr-1">
                                {renderColor(item.color)}
                                {item.key}
                            </td>
                            <td className="py-0.5 text-right font-mono font-medium">{item.count}</td>
                            <td className="py-0.5 pl-1 text-right text-muted-foreground w-12">
                                {total > 0 ? ((item.count / total) * 100).toFixed(0) : 0}%
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function CollapsibleTable({ title, expanded, onToggle, children, className }: {
    title: string
    expanded: boolean
    onToggle: () => void
    children: React.ReactNode
    className?: string
}) {
    return (
        <div className={className || 'border-t pt-2 mb-2'}>
            <button
                type="button"
                className="flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                onClick={onToggle}
            >
                <span>{title}</span>
                {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
            {expanded && (
                <div className="mt-1 max-h-[200px] overflow-auto">
                    {children}
                </div>
            )}
        </div>
    )
}

function InsightsContent({ insightsData, onOpenInsight, onSetPackage, onShowAndFocusNode, t, locale }: {
    insightsData: any
    onOpenInsight: (req: DrilldownRequest) => void
    onSetPackage: (pkg: string) => void
    onShowAndFocusNode: (id: string) => void
    t: (key: string, params?: Record<string, any>) => string
    locale: string
}) {
    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
                {[
                    { label: t('graph.insights.summary.packages'), value: insightsData.summary.packages },
                    { label: t('graph.insights.summary.functions'), value: insightsData.summary.functions },
                    { label: t('graph.insights.summary.methods'), value: insightsData.summary.methods },
                    { label: t('graph.insights.summary.calls'), value: insightsData.summary.calls },
                    { label: locale === 'zh' ? '读取' : 'Reads', value: insightsData.summary.reads ?? 0, color: 'text-sky-500' },
                    { label: locale === 'zh' ? '写入' : 'Writes', value: insightsData.summary.writes ?? 0, color: 'text-orange-500' },
                ].map((item) => (
                    <div key={item.label} className="rounded-md border bg-muted/30 p-2">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</span>
                        <span className={`block mt-1 text-lg font-bold ${item.color || 'text-foreground'}`}>{item.value}</span>
                    </div>
                ))}
            </div>

            <InsightSection
                title={t('graph.insights.hotLibraries')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.hot_libraries}
                renderItem={(item) => ({
                    key: `library-${item.name}`,
                    name: item.name,
                    detail: `${t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })} · ${t('graph.insights.refsCompact', { count: item.references })}`,
                    score: item.score,
                    onClick: () => onOpenInsight({ kind: 'library', key: item.name }),
                })}
            />

            <InsightSection
                title={t('graph.insights.hotPackages')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.hot_packages}
                renderItem={(item) => ({
                    key: `package-${item.name}`,
                    name: item.qualified_name || item.name,
                    detail: `${t('graph.insights.entitiesCompact', { count: item.entity_count })} · ${t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })}`,
                    score: item.score,
                    onClick: () => {
                        onSetPackage(item.qualified_name || item.name)
                        onOpenInsight({ kind: 'package', key: item.qualified_name || item.name })
                    },
                })}
            />

            <InsightSection
                title={t('graph.insights.hotFiles')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.hot_files}
                renderItem={(item) => ({
                    key: `file-${item.name}`,
                    name: item.file || item.name,
                    detail: `${t('graph.insights.entitiesCompact', { count: item.entity_count })} · ${t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })}`,
                    score: item.score,
                    onClick: () => onOpenInsight({ kind: 'file', key: item.file || item.name }),
                })}
            />

            <InsightSection
                title={t('graph.insights.hotFunctions')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.hot_functions}
                renderItem={(item) => ({
                    key: `function-${item.id || item.qualified_name || item.name}`,
                    name: item.qualified_name || item.name,
                    detail: `${t('graph.insights.incomingCallsCompact', { count: item.incoming_calls })} · ${t('graph.insights.outgoingCallsCompact', { count: item.outgoing_calls })}`,
                    score: item.score,
                    onClick: () => {
                        onOpenInsight({ kind: 'function', id: item.id })
                        if (item.id) onShowAndFocusNode(item.id)
                    },
                })}
            />

            <InsightSection
                title={t('graph.insights.entryFunctions')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.entry_functions}
                renderItem={(item) => ({
                    key: `entry-${item.id || item.qualified_name || item.name}`,
                    name: item.qualified_name || item.name,
                    detail: `${t('graph.insights.incomingCallsCompact', { count: item.incoming_calls })} · ${t('graph.insights.outgoingCallsCompact', { count: item.outgoing_calls })}`,
                    score: item.score,
                    onClick: () => {
                        onOpenInsight({ kind: 'function', id: item.id })
                        if (item.id) onShowAndFocusNode(item.id)
                    },
                })}
            />

            <InsightSection
                title={t('graph.insights.crossPackageCalls')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.cross_package_calls}
                renderItem={(item) => ({
                    key: `cross-${item.source}-${item.target}`,
                    name: `${item.source} -> ${item.target}`,
                    detail: t('graph.insights.callsCompact', { count: item.calls }),
                    score: item.score,
                    onClick: () => onOpenInsight({ kind: 'cross_package', key: item.source, target: item.target }),
                })}
            />

            <InsightSection
                title={t('graph.insights.cyclicPackages')}
                scoreLabel={t('graph.insights.score')}
                items={insightsData.cyclic_packages}
                renderItem={(item) => ({
                    key: `cycle-${item.left}-${item.right}`,
                    name: `${item.left} <-> ${item.right}`,
                    detail: t('graph.insights.cycleCompact', { left: item.calls_left, right: item.calls_right }),
                    score: item.score,
                    onClick: () => onOpenInsight({ kind: 'cycle', key: item.left, target: item.right }),
                })}
            />
        </div>
    )
}

function InsightSection({ title, scoreLabel, items, renderItem }: {
    title: string
    scoreLabel: string
    items: any[]
    renderItem: (item: any) => { key: string; name: string; detail: string; score: number; onClick: () => void }
}) {
    return (
        <div className="border-t pt-2">
            <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{scoreLabel}</span>
            </div>
            {items.map((raw) => {
                const item = renderItem(raw)
                return (
                    <button
                        key={item.key}
                        type="button"
                        className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                        onClick={item.onClick}
                    >
                        <div className="min-w-0 flex-1">
                            <span className="block text-xs font-medium text-foreground break-words">{item.name}</span>
                            <span className="block mt-0.5 text-[11px] text-muted-foreground">{item.detail}</span>
                        </div>
                        <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                    </button>
                )
            })}
        </div>
    )
}
