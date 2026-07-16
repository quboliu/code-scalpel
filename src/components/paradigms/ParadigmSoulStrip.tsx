'use client'

import Link from 'next/link'
import { useEffect, useId, useMemo, useState, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, ExternalLink, GitCompareArrows, X } from 'lucide-react'

import { extractMarkdownHeadings, type MarkdownHeading } from '@/components/doc-collection/markdown-headings'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
    ApiError,
    api,
    type Paradigm,
    type ParadigmAssetKind,
    type ParadigmFrozenVersion,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ParadigmGlyph } from './ParadigmGlyph'
import { ParadigmMarkdown } from './ParadigmMarkdown'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'
import {
    currentParadigmVersionNo,
    paradigmMarkdownForDisplay,
} from './paradigm-ui'

type SoulStripVariant = 'full' | 'compact'

type SoulStripParadigm = {
    paradigm: Paradigm
    versions: ParadigmFrozenVersion[]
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
            versions,
            versionNo: currentParadigmVersionNo(paradigm, versions),
        }
    })

    return { ...response, items }
}

function primarySections(headings: MarkdownHeading[]): MarkdownHeading[] {
    if (headings.length === 0) return []
    const sectionDepth = headings.some((heading) => heading.depth === 2)
        ? 2
        : Math.min(...headings.map((heading) => heading.depth))
    return headings.filter((heading) => heading.depth === sectionDepth)
}

function DisabledPlaceholder({
    label,
    tooltip,
    className,
}: {
    label: string
    tooltip: string
    className?: string
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span className="inline-flex cursor-not-allowed" tabIndex={0}>
                    <button
                        type="button"
                        disabled
                        className={cn(
                            'inline-flex h-7 items-center rounded-full border border-dashed border-gray-300 bg-white px-3 text-[12px] font-medium text-gray-500 disabled:cursor-not-allowed',
                            className,
                        )}
                    >
                        {label}
                    </button>
                </span>
            </TooltipTrigger>
            <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
    )
}

function ParadigmDrawer({
    item,
    drawerId,
    headingIdPrefix,
    onClose,
}: {
    item: SoulStripParadigm
    drawerId: string
    headingIdPrefix: string
    onClose: () => void
}) {
    const { t } = useI18n()
    const markdown = paradigmMarkdownForDisplay(item.paradigm.body_markdown, { dedupeTitle: item.paradigm.title })
    const sections = useMemo(
        () => primarySections(extractMarkdownHeadings(markdown, headingIdPrefix)),
        [headingIdPrefix, markdown],
    )

    const jumpToSection = (event: MouseEvent<HTMLAnchorElement>, sectionId: string) => {
        event.preventDefault()
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    return (
        <div
            id={drawerId}
            role="region"
            aria-label={`${item.paradigm.title} v${item.versionNo}`}
            className="cs-paradigm-hairline mt-3 overflow-hidden rounded-2xl bg-white shadow-[0_12px_36px_rgba(17,24,39,0.13)] ring-1 ring-gray-200/80"
            data-testid="paradigm-soul-drawer"
        >
            <div className="flex min-w-0 items-center gap-2 border-b border-gray-100 bg-white px-4 py-3">
                <ParadigmGlyph className="text-[14px]" />
                <strong className="min-w-0 truncate text-[13px] font-semibold tracking-[-0.01em] text-gray-950">{item.paradigm.title}</strong>
                <ParadigmOriginBadge origin={item.paradigm.origin} />
                <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-gray-500">v{item.versionNo}</span>
                <button
                    type="button"
                    onClick={onClose}
                    className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-gray-400 transition hover:bg-white hover:text-gray-700"
                    aria-label={t('paradigms.soulStrip.close')}
                >
                    <span className="hidden sm:inline">{t('paradigms.soulStrip.close')}</span>
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>

            <div className="grid min-h-[230px] md:grid-cols-[190px_minmax(0,1fr)]">
                <nav
                    className="flex gap-1 overflow-x-auto border-b border-gray-100 bg-gray-50 p-2 md:block md:border-b-0 md:border-r"
                    aria-label={t('paradigms.soulStrip.sections')}
                >
                    {sections.length > 0 ? (
                        sections.map((section, index) => (
                            <a
                                key={section.id}
                                href={`#${section.id}`}
                                onClick={(event) => jumpToSection(event, section.id)}
                                className={cn(
                                    'relative block shrink-0 rounded-md px-2.5 py-1.5 text-[12px] text-gray-500 transition hover:bg-white hover:text-gray-900',
                                    index === 0 && 'cs-paradigm-strip bg-white pl-3.5 font-semibold text-gray-950 shadow-sm',
                                )}
                            >
                                {section.text}
                            </a>
                        ))
                    ) : (
                        <span className="block px-2.5 py-1.5 text-[12px] text-gray-400">
                            {t('paradigms.soulStrip.noSections')}
                        </span>
                    )}
                </nav>

                <div className="min-w-0 p-4 md:max-h-[min(62vh,620px)] md:overflow-y-auto">
                    {markdown.trim() ? (
                        <ParadigmMarkdown
                            markdown={item.paradigm.body_markdown}
                            headingIdPrefix={headingIdPrefix}
                            compact
                            className="text-[13px]"
                            dedupeTitle={item.paradigm.title}
                        />
                    ) : (
                        <p className="text-sm text-gray-500">
                            {item.paradigm.summary || t('paradigms.soulStrip.emptyBody')}
                        </p>
                    )}
                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
                        <Button asChild variant="outline" size="sm">
                            <Link href={`/paradigms/${item.paradigm.id}`}>
                                {t('paradigms.soulStrip.viewDetail')}
                                <ExternalLink className="ml-1 h-3.5 w-3.5" />
                            </Link>
                        </Button>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span className="inline-flex cursor-not-allowed" tabIndex={0}>
                                    <Button size="sm" disabled>
                                        {t('paradigms.soulStrip.createFrom')}
                                    </Button>
                                </span>
                            </TooltipTrigger>
                            <TooltipContent>{t('paradigms.soulStrip.createFromTooltip')}</TooltipContent>
                        </Tooltip>
                        <Button asChild size="sm" variant="outline">
                            <Link href={`/paradigms/fuse?ids=${encodeURIComponent(item.paradigm.id)}`}>
                                <GitCompareArrows className="mr-1 h-3.5 w-3.5" />
                                {t('paradigms.soulStrip.fuse')}
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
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
    const reactId = useId()
    const uniqueId = reactId.replace(/[^A-Za-z0-9_-]/g, '')
    const drawerId = `paradigm-soul-${uniqueId}-drawer`
    const headingIdPrefix = `paradigm-soul-${uniqueId}-section-`
    const [selectedId, setSelectedId] = useState<string | null>(null)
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

    useEffect(() => {
        if (selectedId && !query.data?.items.some((item) => item.paradigm.id === selectedId)) {
            setSelectedId(null)
        }
    }, [query.data?.items, selectedId])

    if (query.data === null) return null

    const extraction = query.data?.extraction
    const failed = Boolean(query.error) || extraction?.status === 'failed'
    const extracting = extraction?.status === 'pending' || extraction?.status === 'processing'
    const loading = !failed && (query.isPending || extracting)
    const errorMessage = extraction?.error || (query.error instanceof Error ? query.error.message : '')
    const selected = query.data?.items.find((item) => item.paradigm.id === selectedId) ?? null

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
                            const active = item.paradigm.id === selectedId
                            return (
                                <button
                                    key={item.paradigm.id}
                                    type="button"
                                    onClick={() => setSelectedId(active ? null : item.paradigm.id)}
                                    className={cn(
                                        'inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 text-[12px] font-semibold text-gray-800 shadow-[0_1px_2px_rgb(16,24,40,0.06)] ring-1 transition-all hover:-translate-y-px hover:shadow-[0_3px_10px_rgb(37,99,235,0.16)] hover:ring-[var(--cs-paradigm-from)]/40',
                                        active
                                            ? '-translate-y-px shadow-[0_3px_10px_rgb(37,99,235,0.18)] ring-[var(--cs-paradigm-from)]/50'
                                            : 'ring-gray-200',
                                    )}
                                    aria-expanded={active}
                                    aria-controls={drawerId}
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

            {selected ? (
                <ParadigmDrawer
                    item={selected}
                    drawerId={drawerId}
                    headingIdPrefix={headingIdPrefix}
                    onClose={() => setSelectedId(null)}
                />
            ) : null}
        </section>
    )
}
