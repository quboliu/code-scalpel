'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { AlertCircle, ArrowRight, GitCompareArrows, LibraryBig } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

import {
    ParadigmGlyph,
    ParadigmOriginFilter,
    type ParadigmOriginFilterValue,
    ParadigmShelfCard,
    PARADIGM_KIND_ICONS,
} from '@/components/paradigms'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import {
    api,
    type ParadigmListFilters,
    type ParadigmTargetKind,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import { hydrateShelfItem } from '../model'
import { buildFusionHref } from '../fusion-navigation'

type TargetKindFilter = 'all' | ParadigmTargetKind

const TARGET_KINDS: ParadigmTargetKind[] = ['codeset', 'document', 'diagram', 'table']
const STAT_KINDS: ParadigmTargetKind[] = ['codeset', 'document', 'diagram']

export default function ParadigmShelfPage() {
    const { locale, t } = useI18n()
    const [targetKind, setTargetKind] = useState<TargetKindFilter>('all')
    const [origin, setOrigin] = useState<ParadigmOriginFilterValue>('all')
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
    const router = useRouter()

    const filters: ParadigmListFilters = {
        target_kind: targetKind === 'all' ? undefined : targetKind,
        origin: origin === 'all' ? undefined : origin,
    }

    const shelfQuery = useQuery({
        queryKey: ['paradigms', 'shelf', filters.target_kind ?? 'all', filters.origin ?? 'all'],
        queryFn: async () => {
            const response = await api.paradigms.list(filters)
            const items = await Promise.all(response.paradigms.map(hydrateShelfItem))
            return {
                total: response.total,
                items: items.sort((a, b) =>
                    new Date(b.paradigm.updated_at).getTime() - new Date(a.paradigm.updated_at).getTime(),
                ),
            }
        },
    })

    const items = shelfQuery.data?.items ?? []

    const kindStats = useMemo(() => {
        const byKind = Object.fromEntries(STAT_KINDS.map((kind) => [kind, 0])) as Record<ParadigmTargetKind, number>
        for (const item of items) {
            if (item.paradigm.target_kind in byKind) byKind[item.paradigm.target_kind] += 1
        }
        return byKind
    }, [items])

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            {/* hero 顶光：极淡蓝紫 radial，白底之上（亮基调铁律） */}
            <div className="bg-[radial-gradient(90%_320px_at_18%_0%,rgb(37_99_235/0.055),transparent_70%)] dark:bg-none">
                <div className="mx-auto w-full max-w-6xl px-4 pb-6 pt-6 sm:px-6 lg:px-8">
                    <div className="text-[12px] text-gray-400">
                        <span>{t('paradigms.shelf.myAssets')}</span>
                        <span className="px-1.5">/</span>
                        <strong className="font-semibold text-gray-700 dark:text-gray-200">
                            {t('paradigms.moduleLabel')}
                        </strong>
                    </div>

                    <h1 className="mt-5 flex items-baseline gap-2.5 text-[26px] font-semibold leading-8 tracking-tight text-gray-950 dark:text-gray-100">
                        <ParadigmGlyph className="text-[24px]" />
                        {t('paradigms.moduleLabel')}
                    </h1>
                    <p className="mt-1.5 max-w-xl text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                        {t('paradigms.shelf.subtitle')}
                    </p>

                    {!shelfQuery.isLoading && !shelfQuery.isError && items.length > 0 ? (
                        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-gray-500 dark:text-gray-400">
                            <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                                {t('paradigms.space.statParadigms', { count: shelfQuery.data?.total ?? items.length })}
                            </span>
                            <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                            <span className="inline-flex items-center gap-2.5">
                                {STAT_KINDS.map((kind) => {
                                    const KindIcon = PARADIGM_KIND_ICONS[kind]
                                    return (
                                        <span key={kind} className="inline-flex items-center gap-1 tabular-nums">
                                            <KindIcon className="h-3 w-3 text-gray-400" />
                                            {t(`paradigms.targetKind.${kind}`)} {kindStats[kind]}
                                        </span>
                                    )
                                })}
                            </span>
                        </div>
                    ) : null}
                </div>
            </div>

            <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
                <nav
                    aria-label={t('paradigms.shelf.assetCategories')}
                    className="flex min-w-0 overflow-x-auto border-b border-gray-100 dark:border-gray-800"
                >
                    <CategoryLink href="/doc-collections" label={t('paradigms.shelf.categoryDocuments')} />
                    <CategoryLink href="/diagram-sets" label={t('paradigms.shelf.categoryDiagrams')} />
                    <CategoryLink
                        href="/paradigms"
                        label={t('paradigms.moduleLabel')}
                        glyph
                        count={shelfQuery.data?.total}
                        active
                    />
                    <CategoryLink href="/tack/skills" label={t('paradigms.shelf.categorySkills')} />
                </nav>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                    <div className="w-40 max-w-full">
                        <Select
                            aria-label={t('paradigms.shelf.typeFilterLabel')}
                            value={targetKind}
                            onChange={(event) => setTargetKind(event.target.value as TargetKindFilter)}
                            className="h-8 rounded-full border-gray-200 bg-white py-1 pl-3.5 text-[12px] font-medium shadow-sm"
                        >
                            <option value="all">{t('paradigms.targetKind.all')}</option>
                            {TARGET_KINDS.map((kind) => (
                                <option key={kind} value={kind}>{t(`paradigms.targetKind.${kind}`)}</option>
                            ))}
                        </Select>
                    </div>
                    <ParadigmOriginFilter value={origin} onChange={setOrigin} />
                    <div className="ml-auto flex items-center gap-2">
                        <Button size="sm" variant="outline" className="h-8 rounded-full px-3.5" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}>
                            <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.actions.fuse')}
                        </Button>
                        {selectionMode ? <Button size="sm" className="h-8 rounded-full px-3.5" disabled={selectedIds.size < 2} onClick={() => { const result = buildFusionHref(Array.from(selectedIds), '/paradigms'); if (result.ok) { router.push(result.href) } else if (result.error !== 'empty-selection') { toast.error(t('paradigms.fusion.selectionHandoffError')) } }}>
                            {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                        </Button> : null}
                    </div>
                </div>

                <div className="mt-5">
                    {shelfQuery.isLoading ? (
                        <AssetGrid>
                            {Array.from({ length: 6 }, (_, index) => <CardSkeleton key={index} />)}
                        </AssetGrid>
                    ) : shelfQuery.isError ? (
                        <EmptyState
                            icon={<AlertCircle className="h-9 w-9" />}
                            title={t('paradigms.shelf.errorTitle')}
                            description={shelfQuery.error instanceof Error ? shelfQuery.error.message : t('paradigms.shelf.errorDescription')}
                            action={<Button size="sm" onClick={() => shelfQuery.refetch()}>{t('paradigms.actions.retry')}</Button>}
                        />
                    ) : items.length === 0 ? (
                        <EmptyState
                            icon={<LibraryBig className="h-10 w-10" />}
                            title={t('paradigms.shelf.emptyTitle')}
                            description={t('paradigms.shelf.emptyDescription')}
                            action={(
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className="inline-flex" tabIndex={0}>
                                            <Button size="sm" disabled className="gap-1.5">
                                                {t('paradigms.shelf.emptyAction')}
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Button>
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent>{t('paradigms.shelf.s5Tooltip')}</TooltipContent>
                                </Tooltip>
                            )}
                        />
                    ) : (
                        <AssetGrid>
                            {items.map((item) => (
                                <ParadigmShelfCard key={item.paradigm.id} item={item} locale={locale} t={t} selected={selectedIds.has(item.paradigm.id)} onSelect={selectionMode ? () => setSelectedIds((current) => { const next = new Set(current); next.has(item.paradigm.id) ? next.delete(item.paradigm.id) : next.add(item.paradigm.id); return next }) : undefined} selectAriaLabel={t('paradigms.shelf.selectForFusion', { title: item.paradigm.title })} />
                            ))}
                        </AssetGrid>
                    )}
                </div>
            </div>
        </main>
    )
}

function CategoryLink({
    href,
    label,
    active = false,
    glyph = false,
    count,
}: {
    href: string
    label: string
    active?: boolean
    glyph?: boolean
    count?: number
}) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-[13px] font-medium transition-colors ${
                active
                    ? 'border-[var(--cs-accent)] text-[var(--cs-accent-text)]'
                    : 'border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
            }`}
        >
            {glyph ? <ParadigmGlyph /> : null}
            {label}
            {count != null ? (
                <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                    {count}
                </span>
            ) : null}
        </Link>
    )
}
