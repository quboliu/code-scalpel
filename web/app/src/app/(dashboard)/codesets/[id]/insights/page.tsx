'use client'

import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Flame, Layers, Package, Zap } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { GraphModuleNav } from '@/components/graph-module-nav'

export default function GraphDbInsightsPage() {
    const { locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string

    const { data, isLoading, error } = useQuery({
        queryKey: ['graph-insights', codesetId],
        queryFn: () => api.graph.insights(codesetId),
    })

    if (isLoading) {
        return (
            <div className="space-y-4">
                <GraphModuleNav codesetId={codesetId} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-60" />)}
                </div>
            </div>
        )
    }

    if (error || !data) {
        return (
            <div>
                <GraphModuleNav codesetId={codesetId} />
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                    {locale === 'zh' ? '加载洞察失败' : 'Failed to load insights'}
                </div>
            </div>
        )
    }

    const s = data.summary

    return (
        <div className="space-y-5">
            <GraphModuleNav codesetId={codesetId} />
            {/* Summary stats */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                {[
                    { label: locale === 'zh' ? '包' : 'Packages', value: s.packages },
                    { label: locale === 'zh' ? '函数' : 'Functions', value: s.functions },
                    { label: locale === 'zh' ? '方法' : 'Methods', value: s.methods },
                    { label: locale === 'zh' ? '调用' : 'Calls', value: s.calls },
                    { label: locale === 'zh' ? '引用' : 'References', value: s.references },
                    { label: locale === 'zh' ? '读取' : 'Reads', value: s.reads },
                    { label: locale === 'zh' ? '写入' : 'Writes', value: s.writes },
                ].map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-3">
                            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{item.label}</p>
                            <p className="mt-1 text-xl font-bold text-foreground">{item.value.toLocaleString()}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Hot spots */}
            <div className="grid gap-4 md:grid-cols-2">
                <InsightCard title={locale === 'zh' ? '热点包' : 'Hot Packages'} icon={<Package className="h-4 w-4 text-purple-500" />} items={data.hot_packages} locale={locale} />
                <InsightCard title={locale === 'zh' ? '热点函数' : 'Hot Functions'} icon={<Flame className="h-4 w-4 text-orange-500" />} items={data.hot_functions} locale={locale} />
                <InsightCard title={locale === 'zh' ? '入口函数' : 'Entry Functions'} icon={<Zap className="h-4 w-4 text-emerald-500" />} items={data.entry_functions} locale={locale} />
                <InsightCard title={locale === 'zh' ? '热点文件' : 'Hot Files'} icon={<Layers className="h-4 w-4 text-blue-500" />} items={data.hot_files} locale={locale} />
            </div>

            {/* Cross-package calls */}
            {data.cross_package_calls.length > 0 && (
                <div className="rounded-xl border overflow-hidden">
                    <div className="flex items-center gap-2 bg-muted/30 px-4 py-3 border-b">
                        <ArrowRight className="h-4 w-4 text-amber-500" />
                        <span className="text-sm font-medium text-foreground">{locale === 'zh' ? '跨包调用' : 'Cross-Package Calls'}</span>
                        <Badge variant="secondary" className="text-[10px]">{data.cross_package_calls.length}</Badge>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                                <tr className="border-b text-xs text-muted-foreground">
                                    <th className="px-4 py-2 text-left">{locale === 'zh' ? '来源' : 'Source'}</th>
                                    <th className="px-4 py-2 text-center">→</th>
                                    <th className="px-4 py-2 text-left">{locale === 'zh' ? '目标' : 'Target'}</th>
                                    <th className="px-4 py-2 text-right">{locale === 'zh' ? '调用数' : 'Calls'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.cross_package_calls.slice(0, 20).map((item, i) => (
                                    <tr key={i} className="border-b border-border/50 hover:bg-muted/30">
                                        <td className="px-4 py-2 font-mono text-xs text-foreground">{item.source}</td>
                                        <td className="px-4 py-2 text-center text-muted-foreground">→</td>
                                        <td className="px-4 py-2 font-mono text-xs text-foreground">{item.target}</td>
                                        <td className="px-4 py-2 text-right font-mono text-xs text-muted-foreground">{item.calls}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Cyclic packages */}
            {data.cyclic_packages.length > 0 && (
                <div className="rounded-xl border overflow-hidden">
                    <div className="flex items-center gap-2 bg-muted/30 px-4 py-3 border-b">
                        <AlertTriangle className="h-4 w-4 text-red-500" />
                        <span className="text-sm font-medium text-foreground">{locale === 'zh' ? '循环依赖' : 'Cyclic Dependencies'}</span>
                        <Badge variant="destructive" className="text-[10px]">{data.cyclic_packages.length}</Badge>
                    </div>
                    <div className="p-4 space-y-2">
                        {data.cyclic_packages.map((cycle, i) => (
                            <div key={i} className="flex items-center gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm">
                                <span className="font-mono text-red-700">{cycle.left}</span>
                                <span className="text-red-400">⇄</span>
                                <span className="font-mono text-red-700">{cycle.right}</span>
                                <span className="ml-auto text-xs text-red-500">{cycle.calls_left + cycle.calls_right} calls</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

function InsightCard({ title, icon, items, locale }: {
    title: string
    icon: React.ReactNode
    items: Array<{ name: string; score: number }>
    locale: string
}) {
    return (
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">{icon} {title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
                {(!items || items.length === 0) ? (
                    <p className="text-sm text-muted-foreground">{locale === 'zh' ? '暂无数据' : 'No data'}</p>
                ) : items.slice(0, 10).map((item, idx) => (
                    <div key={idx} className="flex items-center gap-3 rounded-md px-2 py-1.5 text-xs hover:bg-muted/50 transition-colors">
                        <span className="w-5 text-right text-[10px] font-mono text-muted-foreground">{idx + 1}</span>
                        <span className="flex-1 min-w-0 truncate font-mono text-foreground">{item.name}</span>
                        <span className="shrink-0 font-mono text-muted-foreground">{item.score.toLocaleString()}</span>
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}
