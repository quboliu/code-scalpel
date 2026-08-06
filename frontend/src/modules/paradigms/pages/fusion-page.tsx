'use client'

import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'next/navigation'

import { FusionParadigmCanvas } from '@/components/paradigms/FusionParadigmCanvas'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { safeRedirect } from '@/lib/safeRedirect'
import {
    partitionFusionSources,
    resolveFusionSelection,
} from '@/modules/paradigms/fusion-navigation'
import { mapWithConcurrency } from '@/modules/paradigms/map-with-concurrency'

/**
 * 与最终布局同构的加载门：header 条 + 侧栏/主区双列骨架。
 * 加载期间绝不渲染空 Canvas，避免「源范式不足」的误导性空态闪烁。
 */
function FusionSourcesSkeleton() {
    const { t } = useI18n()
    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6" role="status" aria-label={t('paradigms.fusion.loadingSources')}>
                <span className="sr-only">{t('paradigms.fusion.loadingSources')}</span>
                <div className="flex items-center gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div className="h-6 w-40 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800" />
                    <div className="ml-auto h-8 w-24 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800" />
                </div>
                <div className="mt-4 grid min-h-[620px] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 lg:grid-cols-[300px_minmax(0,1fr)] dark:bg-gray-950 dark:ring-gray-800">
                    <div className="space-y-2.5 border-b border-gray-100 bg-gray-50/70 p-4 lg:border-b-0 lg:border-r dark:border-gray-800 dark:bg-gray-900/40">
                        {Array.from({ length: 3 }, (_, index) => (
                            <div key={index} className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
                        ))}
                    </div>
                    <div className="space-y-3 p-4 sm:p-6">
                        <div className="h-5 w-48 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800" />
                        <div className="h-10 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
                        <div className="h-20 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
                        <div className="h-64 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
                    </div>
                </div>
            </div>
        </main>
    )
}

export default function ParadigmFusionPage() {
    const searchParams = useSearchParams()
    const selection = resolveFusionSelection({
        ids: searchParams.get('ids'),
        selectionKey: searchParams.get('selection_key'),
    })
    const backHref = safeRedirect(searchParams.get('from'), '/paradigms')

    const query = useQuery({
        queryKey: ['paradigms', 'fusion-sources', selection.ids],
        queryFn: async () => {
            const results = await mapWithConcurrency(selection.ids, (id) => api.paradigms.get(id), 4)
            return partitionFusionSources(selection.ids, results)
        },
        enabled: selection.ids.length > 0,
    })

    if (selection.ids.length > 0 && query.isPending) {
        return <FusionSourcesSkeleton />
    }

    return (
        <FusionParadigmCanvas
            paradigms={query.data?.paradigms ?? []}
            sourceErrors={query.data?.sourceErrors ?? []}
            backHref={backHref}
            handoffFailed={selection.handoffFailed}
        />
    )
}
