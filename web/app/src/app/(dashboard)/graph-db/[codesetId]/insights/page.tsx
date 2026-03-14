'use client'

import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

export default function GraphDbInsightsPage() {
    const { t } = useI18n()
    const params = useParams()
    const codesetId = params.codesetId as string

    const { data, isLoading, error } = useQuery({
        queryKey: ['graph-insights', codesetId],
        queryFn: () => api.graph.insights(codesetId),
    })

    if (isLoading) {
        return (
            <div className="grid gap-4 md:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-40" />
                ))}
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                {t('graphDb.insightsError')}
            </div>
        )
    }

    if (!data) {
        return (
            <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {t('graphDb.noInsights')}
            </div>
        )
    }

    const sections = [
        { title: t('graph.insights.hotPackages'), items: data.hot_packages || [] },
        { title: t('graph.insights.hotFunctions'), items: data.hot_functions || [] },
        { title: t('graph.insights.entryFunctions'), items: data.entry_functions || [] },
        { title: t('graph.insights.crossPackageCalls'), items: data.cross_package_calls || [] },
    ]

    return (
        <div className="grid gap-4 md:grid-cols-2">
            {sections.map((section) => (
                <Card key={section.title}>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">{section.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {section.items.length === 0 ? (
                            <p className="text-sm text-muted-foreground">{t('graphDb.noData')}</p>
                        ) : (
                            <div className="space-y-2">
                                {section.items.slice(0, 10).map((item: any, idx: number) => (
                                    <div key={idx} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2 text-sm">
                                        <span className="truncate text-foreground">{item.name || item.label || JSON.stringify(item)}</span>
                                        {item.score != null && (
                                            <span className="ml-2 shrink-0 font-mono text-xs text-muted-foreground">{item.score}</span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            ))}
        </div>
    )
}
