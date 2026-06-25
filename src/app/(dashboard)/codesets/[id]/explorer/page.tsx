'use client'

import { useMemo } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { GraphModuleNav } from '@/components/graph-module-nav'

// Node type colors
const TYPE_COLORS: Record<string, string> = {
    Function: '#22c55e', Method: '#16a34a', Package: '#7c3aed',
    Struct: '#0891b2', Interface: '#8b5cf6', Variable: '#d97706',
    Constant: '#ea580c', TypeAlias: '#6366f1', Field: '#f59e0b', File: '#64748b',
}

function StatsCardSkeleton() {
    return (
        <Card>
            <CardContent className="p-4">
                <Skeleton className="h-3 w-20 mb-2" />
                <Skeleton className="h-7 w-16" />
            </CardContent>
        </Card>
    )
}

function SectionSkeleton({ rows = 4 }: { rows?: number }) {
    return (
        <div className="rounded-xl border p-4 space-y-3">
            <Skeleton className="h-4 w-32" />
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: rows }).map((_, i) => (
                    <Skeleton key={i} className="h-10 rounded-lg" />
                ))}
            </div>
        </div>
    )
}

function ErrorBanner({ message }: { message: string }) {
    return (
        <div className="rounded-xl border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive">
            {message}
        </div>
    )
}

export default function GraphDbExplorerPage() {
    const { locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string

    const zh = locale === 'zh'

    const summaryQuery = useQuery({
        queryKey: ['catalog-summary', codesetId],
        queryFn: () => api.graph.catalogSummary(codesetId),
    })

    const graphQuery = useQuery({
        queryKey: ['graph-data', codesetId, 200],
        queryFn: () => api.graph.get(codesetId, 200),
    })

    const summary = summaryQuery.data
    const graphData = graphQuery.data

    // Compute edge type distribution
    const edgeTypeDist = useMemo(() => {
        if (!graphData?.edges) return []
        const map = new Map<string, number>()
        graphData.edges.forEach(e => map.set(e.type, (map.get(e.type) || 0) + 1))
        return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
    }, [graphData])

    const isLoading = summaryQuery.isLoading || graphQuery.isLoading
    const hasError = summaryQuery.isError || graphQuery.isError

    return (
        <div className="space-y-5">
            <GraphModuleNav codesetId={codesetId} />
            {/* Error banners */}
            {summaryQuery.isError && (
                <ErrorBanner message={zh ? `加载目录摘要失败: ${summaryQuery.error?.message}` : `Failed to load catalog summary: ${summaryQuery.error?.message}`} />
            )}
            {graphQuery.isError && (
                <ErrorBanner message={zh ? `加载图数据失败: ${graphQuery.error?.message}` : `Failed to load graph data: ${graphQuery.error?.message}`} />
            )}

            {/* Stats row */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {isLoading ? (
                    <>
                        <StatsCardSkeleton />
                        <StatsCardSkeleton />
                        <StatsCardSkeleton />
                        <StatsCardSkeleton />
                    </>
                ) : (
                    <>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    {zh ? '总节点' : 'Total Nodes'}
                                </p>
                                <p className="mt-1 text-2xl font-bold text-foreground">{summary?.total?.toLocaleString() || '—'}</p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    {zh ? '总边数' : 'Total Edges'}
                                </p>
                                <p className="mt-1 text-2xl font-bold text-foreground">{graphData?.total_edges?.toLocaleString() || '—'}</p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    {zh ? '节点类型' : 'Node Types'}
                                </p>
                                <p className="mt-1 text-2xl font-bold text-foreground">{summary?.counts?.length || '—'}</p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    {zh ? '边类型' : 'Edge Types'}
                                </p>
                                <p className="mt-1 text-2xl font-bold text-foreground">{edgeTypeDist.length || '—'}</p>
                            </CardContent>
                        </Card>
                    </>
                )}
            </div>

            {/* Node type distribution */}
            {isLoading ? (
                <SectionSkeleton rows={6} />
            ) : summary?.counts && summary.counts.length > 0 ? (
                <div className="rounded-xl border p-4">
                    <h3 className="text-sm font-medium text-foreground mb-3">
                        {zh ? '节点类型分布' : 'Node Type Distribution'}
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                        {summary.counts.map(item => (
                            <div key={item.type} className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5">
                                <span
                                    className="inline-block h-3 w-3 rounded-full shrink-0"
                                    style={{ backgroundColor: TYPE_COLORS[item.type] || '#94a3b8' }}
                                />
                                <span className="text-sm text-foreground flex-1">{item.type}</span>
                                <span className="font-mono text-sm font-medium text-foreground">
                                    {item.count.toLocaleString()}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            ) : null}

            {/* Edge type distribution */}
            {isLoading ? (
                <SectionSkeleton rows={4} />
            ) : edgeTypeDist.length > 0 ? (
                <div className="rounded-xl border p-4">
                    <h3 className="text-sm font-medium text-foreground mb-3">
                        {zh ? '边类型分布' : 'Edge Type Distribution'}
                    </h3>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {edgeTypeDist.map(([type, count]) => (
                            <div key={type} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
                                <span className="text-sm text-foreground">{type}</span>
                                <span className="font-mono text-sm text-muted-foreground">{count.toLocaleString()}</span>
                            </div>
                        ))}
                    </div>
                </div>
            ) : null}

            {/* Sample nodes table */}
            {isLoading ? (
                <div className="rounded-xl border overflow-hidden">
                    <div className="px-4 py-3 border-b bg-muted/30">
                        <Skeleton className="h-4 w-24" />
                    </div>
                    <div className="p-4 space-y-2">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <Skeleton key={i} className="h-8 rounded" />
                        ))}
                    </div>
                </div>
            ) : graphData?.nodes && graphData.nodes.length > 0 ? (
                <div className="rounded-xl border overflow-hidden">
                    <div className="px-4 py-3 border-b bg-muted/30">
                        <h3 className="text-sm font-medium text-foreground">
                            {zh ? '示例节点' : 'Sample Nodes'}
                        </h3>
                    </div>
                    <div className="overflow-auto max-h-[400px]">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                                <tr className="border-b text-left text-xs text-muted-foreground">
                                    <th className="px-4 py-2">{zh ? '名称' : 'Name'}</th>
                                    <th className="px-4 py-2">{zh ? '类型' : 'Type'}</th>
                                    <th className="px-4 py-2 font-mono">ID</th>
                                </tr>
                            </thead>
                            <tbody>
                                {graphData.nodes.slice(0, 50).map(node => (
                                    <tr key={node.id} className="border-b border-border/50 hover:bg-muted/30">
                                        <td className="px-4 py-2 font-medium text-foreground">{node.name}</td>
                                        <td className="px-4 py-2">
                                            <span className="inline-flex items-center gap-1.5">
                                                <span
                                                    className="h-2 w-2 rounded-full"
                                                    style={{ backgroundColor: TYPE_COLORS[node.type] || '#94a3b8' }}
                                                />
                                                <span className="text-muted-foreground">{node.type}</span>
                                            </span>
                                        </td>
                                        <td className="px-4 py-2 font-mono text-xs text-muted-foreground truncate max-w-[200px]">
                                            {node.id}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : !hasError ? (
                <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
                    {zh ? '暂无节点数据' : 'No node data available'}
                </div>
            ) : null}
        </div>
    )
}
