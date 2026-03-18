'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
    onClose: () => void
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
    onClose,
    t,
    locale,
}: GraphStatsSidebarProps) {
    const [activeSection, setActiveSection] = useState<string | null>('stats')

    const toggleSection = (section: string) => {
        setActiveSection(activeSection === section ? null : section)
    }

    return (
        <aside className="absolute right-0 top-0 bottom-0 z-10 flex w-[320px] flex-col border-l bg-card shadow-xl animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b px-4 py-3">
                <h3 className="text-sm font-semibold text-foreground">
                    {locale === 'zh' ? '图谱洞察' : 'Graph Insights'}
                </h3>
                <div className="flex items-center gap-2">
                    <Link
                        href={`/codesets/${projectId}/graph/catalog`}
                        className="text-[11px] text-primary hover:underline"
                    >
                        {locale === 'zh' ? '完整目录' : 'Full Catalog'}
                    </Link>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto">
                {/* Stats Section */}
                {graphReady && (
                    <AccordionSection
                        title={locale === 'zh' ? '当前视图统计' : 'View Stats'}
                        isOpen={activeSection === 'stats'}
                        onToggle={() => toggleSection('stats')}
                    >
                        <div className="grid grid-cols-3 gap-1.5 mb-3">
                            {[
                                { label: locale === 'zh' ? '节点' : 'Nodes', value: stats.visibleNodes },
                                { label: locale === 'zh' ? '边' : 'Edges', value: stats.visibleEdges },
                                { label: locale === 'zh' ? '包数' : 'Pkgs', value: stats.packageDist.length },
                                { label: locale === 'zh' ? '密度' : 'Density', value: stats.density.toFixed(3) },
                                { label: locale === 'zh' ? '平均度' : 'Avg Deg', value: stats.avgDegree.toFixed(1) },
                                { label: locale === 'zh' ? '孤立' : 'Isolated', value: stats.isolatedNodes },
                            ].map((item) => (
                                <div key={item.label} className="rounded-md border bg-muted/30 px-2 py-1.5 text-center">
                                    <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</span>
                                    <span className="block text-sm font-bold text-foreground tabular-nums">{item.value}</span>
                                </div>
                            ))}
                        </div>

                        {(stats.maxInDegree || stats.maxOutDegree) && (
                            <div className="space-y-1 mb-3">
                                {stats.maxOutDegree && stats.maxOutDegree.degree > 0 && (
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-muted-foreground">{locale === 'zh' ? '最大出度' : 'Max Out-Deg'}</span>
                                        <span className="font-medium text-foreground truncate max-w-[140px] ml-2" title={stats.maxOutDegree.label}>{stats.maxOutDegree.label}</span>
                                        <Badge variant="secondary" className="ml-1 text-[9px] shrink-0">{stats.maxOutDegree.degree}</Badge>
                                    </div>
                                )}
                                {stats.maxInDegree && stats.maxInDegree.degree > 0 && (
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-muted-foreground">{locale === 'zh' ? '最大入度' : 'Max In-Deg'}</span>
                                        <span className="font-medium text-foreground truncate max-w-[140px] ml-2" title={stats.maxInDegree.label}>{stats.maxInDegree.label}</span>
                                        <Badge variant="secondary" className="ml-1 text-[9px] shrink-0">{stats.maxInDegree.degree}</Badge>
                                    </div>
                                )}
                            </div>
                        )}

                        {stats.nodeTypeDist.length > 0 && (
                            <DistributionTable
                                title={locale === 'zh' ? '节点类型' : 'Node Types'}
                                items={stats.nodeTypeDist.map(i => ({ key: i.type, color: i.color, count: i.count }))}
                                total={stats.visibleNodes}
                                renderColor={(color) => <span className="inline-block h-2 w-2 rounded-full mr-1" style={{ backgroundColor: color }} />}
                            />
                        )}

                        {stats.edgeTypeDist.length > 0 && (
                            <DistributionTable
                                title={locale === 'zh' ? '边类型' : 'Edge Types'}
                                items={stats.edgeTypeDist.map(i => ({ key: i.type, color: i.color, count: i.count }))}
                                total={stats.visibleEdges}
                                renderColor={(color) => <span className="inline-block h-0 w-3 border-t-2 mr-1 align-middle" style={{ borderColor: color }} />}
                            />
                        )}

                        {stats.packageDist.length > 0 && (
                            <DistributionTable
                                title={locale === 'zh' ? '包分布' : 'Packages'}
                                items={stats.packageDist.slice(0, 8).map(i => ({ key: i.name, color: '#94a3b8', count: i.count }))}
                                total={stats.visibleNodes}
                                renderColor={() => null}
                            />
                        )}
                    </AccordionSection>
                )}

                {/* Insights Section */}
                {insightsData && (
                    <AccordionSection
                        title={locale === 'zh' ? '语义洞察' : 'Semantic Insights'}
                        isOpen={activeSection === 'insights'}
                        onToggle={() => toggleSection('insights')}
                    >
                        <InsightsContent
                            insightsData={insightsData}
                            onOpenInsight={onOpenInsight}
                            onSetPackage={onSetPackage}
                            onShowAndFocusNode={onShowAndFocusNode}
                            t={t}
                            locale={locale}
                        />
                    </AccordionSection>
                )}
            </div>
        </aside>
    )
}

/* ─── Sub-components ─── */

function AccordionSection({ title, isOpen, onToggle, children }: {
    title: string
    isOpen: boolean
    onToggle: () => void
    children: React.ReactNode
}) {
    return (
        <div className="border-b">
            <button
                type="button"
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/30 transition-colors"
                onClick={onToggle}
            >
                <span>{title}</span>
                {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            {isOpen && (
                <div className="px-4 pb-4">
                    {children}
                </div>
            )}
        </div>
    )
}

function DistributionTable({ title, items, total, renderColor }: {
    title: string
    items: { key: string; color: string; count: number }[]
    total: number
    renderColor: (color: string) => React.ReactNode
}) {
    return (
        <div className="mb-3">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{title}</span>
            <table className="w-full text-[11px]">
                <tbody>
                    {items.map((item) => (
                        <tr key={item.key} className="border-b border-dashed last:border-0">
                            <td className="py-0.5 pr-1 truncate max-w-[160px]" title={item.key}>
                                {renderColor(item.color)}
                                {item.key}
                            </td>
                            <td className="py-0.5 text-right font-mono font-medium tabular-nums">{item.count}</td>
                            <td className="py-0.5 pl-1 text-right text-muted-foreground w-10 tabular-nums">
                                {total > 0 ? ((item.count / total) * 100).toFixed(0) : 0}%
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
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
            <div className="grid grid-cols-3 gap-1.5">
                {[
                    { label: t('graph.insights.summary.packages'), value: insightsData.summary.packages },
                    { label: t('graph.insights.summary.functions'), value: insightsData.summary.functions },
                    { label: t('graph.insights.summary.methods'), value: insightsData.summary.methods },
                    { label: t('graph.insights.summary.calls'), value: insightsData.summary.calls },
                    { label: locale === 'zh' ? '读取' : 'Reads', value: insightsData.summary.reads ?? 0 },
                    { label: locale === 'zh' ? '写入' : 'Writes', value: insightsData.summary.writes ?? 0 },
                ].map((item) => (
                    <div key={item.label} className="rounded-md border bg-muted/30 px-2 py-1.5 text-center">
                        <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</span>
                        <span className="block text-sm font-bold text-foreground tabular-nums">{item.value}</span>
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
                    name: `${item.source} → ${item.target}`,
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
                    name: `${item.left} ↔ ${item.right}`,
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
    if (!items || items.length === 0) return null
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
