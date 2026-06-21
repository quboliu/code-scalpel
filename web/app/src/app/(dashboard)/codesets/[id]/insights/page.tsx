'use client'

import type { ReactNode } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Flame, Layers, Package, Zap } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { GraphModuleNav } from '@/components/graph-module-nav'
import { cn } from '@/lib/utils'

export default function GraphDbInsightsPage() {
    const { locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string
    const zh = locale === 'zh'

    const { data, isLoading, error } = useQuery({
        queryKey: ['graph-insights', codesetId],
        queryFn: () => api.graph.insights(codesetId),
    })

    if (isLoading) {
        return (
            <div className="space-y-4">
                <GraphModuleNav codesetId={codesetId} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                    {Array.from({ length: 7 }).map((_, i) => (
                        <CardSkeleton key={i} className="h-24" />
                    ))}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <CardSkeleton key={i} className="h-56" />
                    ))}
                </div>
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="space-y-4">
                <GraphModuleNav codesetId={codesetId} />
                <EmptyState
                    icon={<AlertTriangle className="h-10 w-10" />}
                    title={zh ? '加载洞察失败' : 'Failed to load insights'}
                    description={zh ? '请稍后重试，或确认图数据库分析已经完成。' : 'Try again later or confirm graph analysis has completed.'}
                />
            </div>
        )
    }

    const s = data.summary
    const stats = [
        { label: zh ? '包' : 'Packages', value: s.packages, icon: <Package className="h-3.5 w-3.5" /> },
        { label: zh ? '函数' : 'Functions', value: s.functions, icon: <Zap className="h-3.5 w-3.5" /> },
        { label: zh ? '方法' : 'Methods', value: s.methods, icon: <Layers className="h-3.5 w-3.5" /> },
        { label: zh ? '调用' : 'Calls', value: s.calls, icon: <ArrowRight className="h-3.5 w-3.5" /> },
        { label: zh ? '引用' : 'References', value: s.references, icon: <Layers className="h-3.5 w-3.5" /> },
        { label: zh ? '读取' : 'Reads', value: s.reads, icon: <ArrowRight className="h-3.5 w-3.5" /> },
        { label: zh ? '写入' : 'Writes', value: s.writes, icon: <ArrowRight className="h-3.5 w-3.5" /> },
    ]

    return (
        <div className="space-y-5">
            <GraphModuleNav codesetId={codesetId} />

            <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-black/[0.06] pb-3">
                    <div>
                        <h2 className="text-base font-semibold text-neutral-950">{zh ? '图谱洞察' : 'Graph Insights'}</h2>
                        <p className="mt-1 text-sm leading-6 text-neutral-500">
                            {zh ? '从包、函数、调用和依赖关系中提取的结构信号。' : 'Structural signals from packages, functions, calls, and dependencies.'}
                        </p>
                    </div>
                    <Tag label={zh ? '实时数据' : 'Live data'} variant="neutral" />
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                    {stats.map((item) => (
                        <div key={item.label} className="rounded-xl border border-black/[0.07] bg-white p-3 shadow-sm">
                            <div className="flex items-center justify-between gap-2 text-neutral-500">
                                <span className="text-[11px] font-medium uppercase tracking-wide">{item.label}</span>
                                <span className="rounded-md border border-black/[0.06] bg-neutral-50 p-1 text-neutral-400">
                                    {item.icon}
                                </span>
                            </div>
                            <p className="mt-2 text-xl font-semibold tabular-nums text-neutral-950">{item.value.toLocaleString()}</p>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid gap-3 md:grid-cols-2">
                <InsightCard title={zh ? '热点包' : 'Hot Packages'} icon={<Package className="h-4 w-4 text-violet-500" />} items={data.hot_packages} emptyLabel={zh ? '暂无数据' : 'No data'} />
                <InsightCard title={zh ? '热点函数' : 'Hot Functions'} icon={<Flame className="h-4 w-4 text-rose-500" />} items={data.hot_functions} emptyLabel={zh ? '暂无数据' : 'No data'} />
                <InsightCard title={zh ? '入口函数' : 'Entry Functions'} icon={<Zap className="h-4 w-4 text-emerald-600" />} items={data.entry_functions} emptyLabel={zh ? '暂无数据' : 'No data'} />
                <InsightCard title={zh ? '热点文件' : 'Hot Files'} icon={<Layers className="h-4 w-4 text-sky-600" />} items={data.hot_files} emptyLabel={zh ? '暂无数据' : 'No data'} />
            </div>

            {data.cross_package_calls.length > 0 && (
                <section className="overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
                    <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] bg-neutral-50/70 px-4 py-3">
                        <ArrowRight className="h-4 w-4 text-neutral-500" />
                        <h2 className="text-sm font-semibold text-neutral-950">{zh ? '跨包调用' : 'Cross-Package Calls'}</h2>
                        <Tag label={String(data.cross_package_calls.length)} variant="neutral" />
                    </div>
                    <div className="max-h-[300px] overflow-auto">
                        <table className="w-full min-w-[680px] text-sm">
                            <thead className="sticky top-0 bg-neutral-50/95 backdrop-blur">
                                <tr className="border-b border-black/[0.06] text-xs text-neutral-500">
                                    <th className="px-4 py-2 text-left font-medium">{zh ? '来源' : 'Source'}</th>
                                    <th className="px-4 py-2 text-center font-medium">-&gt;</th>
                                    <th className="px-4 py-2 text-left font-medium">{zh ? '目标' : 'Target'}</th>
                                    <th className="px-4 py-2 text-right font-medium">{zh ? '调用数' : 'Calls'}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-black/[0.06]">
                                {data.cross_package_calls.slice(0, 20).map((item, i) => (
                                    <tr key={`${item.source}-${item.target}-${i}`} className="hover:bg-neutral-50/70">
                                        <td className="px-4 py-2 font-mono text-xs text-neutral-950">{item.source}</td>
                                        <td className="px-4 py-2 text-center text-neutral-300">-&gt;</td>
                                        <td className="px-4 py-2 font-mono text-xs text-neutral-950">{item.target}</td>
                                        <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-neutral-500">{item.calls.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {data.cyclic_packages.length > 0 && (
                <section className="overflow-hidden rounded-xl border border-red-100 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center gap-2 border-b border-red-100 bg-red-50/70 px-4 py-3">
                        <AlertTriangle className="h-4 w-4 text-red-600" />
                        <h2 className="text-sm font-semibold text-red-700">{zh ? '循环依赖' : 'Cyclic Dependencies'}</h2>
                        <Tag label={String(data.cyclic_packages.length)} variant="neutral" className="border-red-100 bg-white text-red-700" />
                    </div>
                    <div className="space-y-2 p-4">
                        {data.cyclic_packages.map((cycle, i) => (
                            <div key={`${cycle.left}-${cycle.right}-${i}`} className="flex items-center gap-3 rounded-lg border border-red-100 bg-white px-4 py-3 text-sm">
                                <span className="min-w-0 flex-1 truncate font-mono text-red-700">{cycle.left}</span>
                                <span className="text-red-300">&lt;-&gt;</span>
                                <span className="min-w-0 flex-1 truncate font-mono text-red-700">{cycle.right}</span>
                                <span className="ml-auto shrink-0 text-xs tabular-nums text-red-500">
                                    {cycle.calls_left + cycle.calls_right} {zh ? '次调用' : 'calls'}
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    )
}

function InsightCard({
    title,
    icon,
    items,
    emptyLabel,
}: {
    title: string
    icon: ReactNode
    items: Array<{ name: string; score: number }>
    emptyLabel: string
}) {
    return (
        <Card className="border-black/[0.07] bg-white shadow-sm">
            <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm text-neutral-950">
                    {icon}
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
                {!items || items.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/[0.08] bg-neutral-50/70 px-3 py-8 text-center text-sm text-neutral-500">
                        {emptyLabel}
                    </div>
                ) : (
                    <div className="space-y-1">
                        {items.slice(0, 10).map((item, idx) => (
                            <div key={`${item.name}-${idx}`} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-neutral-50">
                                <span className="w-5 text-right font-mono text-[10px] tabular-nums text-neutral-400">{idx + 1}</span>
                                <span className="min-w-0 flex-1 truncate font-mono text-neutral-950">{item.name}</span>
                                <span className={cn('shrink-0 font-mono tabular-nums text-neutral-500', idx < 3 && 'text-neutral-900')}>
                                    {item.score.toLocaleString()}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
