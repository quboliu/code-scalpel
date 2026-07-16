'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
    ApiError,
    api,
    type Paradigm,
    type ParadigmAssetKind,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useParadigmPeek } from './ParadigmPeekDrawer'
import { currentParadigmVersionNo } from './paradigm-ui'

type SoulStripVariant = 'full' | 'compact'

type SoulStripParadigm = {
    paradigm: Paradigm
    versionNo: number
}

async function loadSoulStrip(assetKind: ParadigmAssetKind, assetId: string) {
    let response
    try {
        response = await api.paradigms.listByAsset({
            asset_kind: assetKind,
            asset_id: assetId,
        })
    } catch (error) {
        // by-asset is owner-scoped. Public asset detail pages are still valid,
        // so their not-found response means "do not mount an owner soul strip".
        if (error instanceof ApiError && error.status === 404) return null
        throw error
    }

    const versionResponses = await Promise.all(
        response.paradigms.map((paradigm) => api.paradigms.listVersions(paradigm.id)),
    )
    const items: SoulStripParadigm[] = response.paradigms.map((paradigm, index) => {
        const versions = versionResponses[index]?.versions ?? []
        return {
            paradigm,
            versionNo: currentParadigmVersionNo(paradigm, versions),
        }
    })

    return { ...response, items }
}

export function ParadigmSoulStrip({
    assetKind,
    assetId,
    variant = 'full',
    className,
}: {
    assetKind: ParadigmAssetKind
    assetId: string
    variant?: SoulStripVariant
    className?: string
}) {
    const { t } = useI18n()
    const { openParadigm } = useParadigmPeek()
    const compact = variant === 'compact'

    const query = useQuery({
        queryKey: ['paradigms', 'by-asset', assetKind, assetId],
        queryFn: () => loadSoulStrip(assetKind, assetId),
        enabled: Boolean(assetId),
        retry: (failureCount) => failureCount < 1,
        refetchInterval: (state) => {
            const status = state.state.data?.extraction?.status
            return status === 'pending' || status === 'processing' ? 3000 : false
        },
    })

    if (query.data === null) return null

    const extraction = query.data?.extraction
    const failed = Boolean(query.error) || extraction?.status === 'failed'
    const extracting = extraction?.status === 'pending' || extraction?.status === 'processing'
    const loading = !failed && (query.isPending || extracting)
    const errorMessage = extraction?.error || (query.error instanceof Error ? query.error.message : '')

    return (
        <section
            className={cn('w-full min-w-0', className)}
            data-state={failed ? 'failed' : loading ? 'loading' : 'ready'}
            data-variant={variant}
            aria-busy={loading}
            aria-live="polite"
        >
            <div
                className={cn(
                    'flex min-w-0 flex-wrap items-center gap-2',
                    compact
                        ? 'cs-paradigm-strip pl-3'
                        : 'cs-paradigm-strip rounded-xl bg-gradient-to-r from-[var(--cs-paradigm-soft)]/70 via-white to-white py-2 pl-4 pr-3 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80',
                )}
            >
                {loading ? (
                    <>
                        <span className="cs-paradigm-mark shrink-0 text-[11px] font-bold tracking-wide">
                            {t('paradigms.soulStrip.label')}
                        </span>
                        <Skeleton className="h-7 w-24 rounded-full motion-reduce:animate-none" />
                        <Skeleton className="h-7 w-32 rounded-full motion-reduce:animate-none" />
                        {extracting ? (
                            <span className="min-w-0 text-[12px] text-gray-500">
                                {t('paradigms.soulStrip.extracting')}
                            </span>
                        ) : null}
                    </>
                ) : failed ? (
                    <>
                        <span className="cs-paradigm-mark shrink-0 text-[11px] font-bold tracking-wide">
                            {t('paradigms.soulStrip.label')}
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] text-red-600">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                                {errorMessage || t('paradigms.soulStrip.failed')}
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={() => query.refetch()}
                            disabled={query.isFetching}
                            className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                            {t('paradigms.soulStrip.retry')}
                        </button>
                    </>
                ) : (
                    <>
                        <span className="cs-paradigm-mark shrink-0 pl-0.5 text-[11px] font-bold tracking-wide">
                            {t('paradigms.soulStrip.label')}
                        </span>
                        {query.data?.items.map((item) => {
                            return (
                                <button
                                    key={item.paradigm.id}
                                    type="button"
                                    onClick={() => openParadigm(item.paradigm.id)}
                                    className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 text-[12px] font-semibold text-gray-800 shadow-[0_1px_2px_rgb(16,24,40,0.06)] ring-1 ring-gray-200 transition-all hover:-translate-y-px hover:shadow-[0_3px_10px_rgb(37,99,235,0.16)] hover:ring-[var(--cs-paradigm-from)]/40"
                                >
                                    <span className="cs-paradigm-dot" data-origin={item.paradigm.origin} />
                                    <span className="truncate">{item.paradigm.title}</span>
                                    <span className="shrink-0 rounded bg-gray-100 px-1 text-[10px] font-semibold tabular-nums text-gray-500">v{item.versionNo}</span>
                                </button>
                            )
                        })}
                        <Button asChild size="sm" variant="outline" className="h-7 rounded-full px-3 text-[12px]">
                            <Link href={`/paradigms/draft?assets=${encodeURIComponent(JSON.stringify([{ asset_kind: assetKind, id: assetId, name: t(`paradigms.assetKind.${assetKind}`) }]))}`}>
                                {t('paradigms.soulStrip.extract')}
                            </Link>
                        </Button>
                    </>
                )}
            </div>
        </section>
    )
}
