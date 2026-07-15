'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { AlertCircle, ArrowRight, LibraryBig } from 'lucide-react'
import { useState } from 'react'

import { currentParadigmVersionNo, ParadigmOriginBadge } from '@/components/paradigms'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import {
    api,
    type Paradigm,
    type ParadigmListFilters,
    type ParadigmOrigin,
    type ParadigmTargetKind,
} from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'

import type { ParadigmShelfItem } from '../model'

type TargetKindFilter = 'all' | ParadigmTargetKind
type OriginFilter = 'all' | ParadigmOrigin

const TARGET_KINDS: ParadigmTargetKind[] = ['codeset', 'document', 'diagram', 'table']
const ORIGINS: ParadigmOrigin[] = ['system', 'user', 'fusion']

async function hydrateShelfItem(paradigm: Paradigm): Promise<ParadigmShelfItem> {
    const [versionResponse, linkResponse] = await Promise.all([
        api.paradigms.listVersions(paradigm.id),
        api.paradigms.listLinks(paradigm.id),
    ])

    return {
        paradigm,
        linkCount: linkResponse.total,
        currentVersionNo: currentParadigmVersionNo(paradigm, versionResponse.versions),
    }
}

export default function ParadigmShelfPage() {
    const { locale, t } = useI18n()
    const [targetKind, setTargetKind] = useState<TargetKindFilter>('all')
    const [origin, setOrigin] = useState<OriginFilter>('all')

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

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
                <div className="text-[12px] text-gray-400">
                    <span>{t('paradigms.shelf.myAssets')}</span>
                    <span className="px-1.5">/</span>
                    <strong className="font-semibold text-gray-700 dark:text-gray-200">
                        {t('paradigms.moduleLabel')}
                    </strong>
                </div>

                <section className="mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
                    <nav
                        aria-label={t('paradigms.shelf.assetCategories')}
                        className="flex min-w-0 overflow-x-auto border-b border-gray-100 px-4 dark:border-gray-800"
                    >
                        <CategoryLink href="/doc-collections" label={t('paradigms.shelf.categoryDocuments')} />
                        <CategoryLink href="/diagram-sets" label={t('paradigms.shelf.categoryDiagrams')} />
                        <CategoryLink href="/paradigms" label={`✦ ${t('paradigms.moduleLabel')} ${shelfQuery.data?.total ?? ''}`} active />
                        <CategoryLink href="/tack/skills" label={t('paradigms.shelf.categorySkills')} />
                    </nav>

                    <div className="p-4 sm:p-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="w-44 max-w-full">
                                <Select
                                    aria-label={t('paradigms.shelf.typeFilterLabel')}
                                    value={targetKind}
                                    onChange={(event) => setTargetKind(event.target.value as TargetKindFilter)}
                                    className="h-8 rounded-lg py-1 text-[12px]"
                                >
                                    <option value="all">{t('paradigms.targetKind.all')}</option>
                                    {TARGET_KINDS.map((kind) => (
                                        <option key={kind} value={kind}>{t(`paradigms.targetKind.${kind}`)}</option>
                                    ))}
                                </Select>
                            </div>
                            <div className="w-44 max-w-full">
                                <Select
                                    aria-label={t('paradigms.shelf.originFilterLabel')}
                                    value={origin}
                                    onChange={(event) => setOrigin(event.target.value as OriginFilter)}
                                    className="h-8 rounded-lg py-1 text-[12px]"
                                >
                                    <option value="all">{t('paradigms.origin.all')}</option>
                                    {ORIGINS.map((itemOrigin) => (
                                        <option key={itemOrigin} value={itemOrigin}>{t(`paradigms.origin.${itemOrigin}`)}</option>
                                    ))}
                                </Select>
                            </div>
                        </div>

                        <div className="mt-4">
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
                                        <ParadigmShelfCard key={item.paradigm.id} item={item} locale={locale} t={t} />
                                    ))}
                                </AssetGrid>
                            )}
                        </div>
                    </div>
                </section>
            </div>
        </main>
    )
}

function CategoryLink({ href, label, active = false }: { href: string; label: string; active?: boolean }) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`shrink-0 border-b-2 px-3 py-3 text-[13px] font-medium transition-colors ${
                active
                    ? 'border-[var(--cs-accent)] text-[var(--cs-accent-text)]'
                    : 'border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
            }`}
        >
            {label}
        </Link>
    )
}

function ParadigmShelfCard({
    item,
    locale,
    t,
}: {
    item: ParadigmShelfItem
    locale: Locale
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    const { paradigm, linkCount, currentVersionNo } = item
    return (
        <Link
            href={`/paradigms/${paradigm.id}`}
            aria-label={t('paradigms.shelf.open', { title: paradigm.title })}
            className="group flex min-h-[178px] flex-col rounded-xl border border-gray-200 bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_5px_18px_rgb(37_99_235/0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30 dark:border-gray-800 dark:bg-gray-950"
        >
            <div className="flex min-w-0 items-center gap-2">
                <span className="rounded-md bg-[var(--cs-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cs-accent-text)]">
                    {t(`paradigms.targetKind.${paradigm.target_kind}`)}
                </span>
                <ParadigmOriginBadge origin={paradigm.origin} />
            </div>

            <h2 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-5 text-gray-950 transition-colors group-hover:text-[var(--cs-accent-text)] dark:text-gray-100">
                <span className="mr-1.5 text-[var(--cs-accent)]">✦</span>
                {paradigm.title}
            </h2>
            {paradigm.summary ? (
                <p className="mt-2 line-clamp-2 text-[12.5px] leading-5 text-gray-500 dark:text-gray-400">
                    {paradigm.summary}
                </p>
            ) : null}

            <footer className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 pt-3 text-[11px] text-gray-400 dark:border-gray-800">
                <span>{t('paradigms.shelf.linkCount', { count: linkCount })}</span>
                <span>{t('paradigms.shelf.version', { version: currentVersionNo })}</span>
                <time className="ml-auto" dateTime={paradigm.updated_at} title={formatDate(paradigm.updated_at, locale)}>
                    {formatDate(paradigm.updated_at, locale)}
                </time>
            </footer>
        </Link>
    )
}
