'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { AlertCircle, ArrowRight, GitCompareArrows, LibraryBig } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { currentParadigmVersionNo, ParadigmShelfCard } from '@/components/paradigms'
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
import { useI18n } from '@/lib/i18n'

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
                            <Button size="sm" variant="outline" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}>
                                <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.shelf.selectionMode')}
                            </Button>
                            {selectionMode ? <Button size="sm" disabled={selectedIds.size < 2} onClick={() => router.push(`/paradigms/fuse?ids=${Array.from(selectedIds).map(encodeURIComponent).join(',')}`)}>
                                {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                            </Button> : null}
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
                                        <ParadigmShelfCard key={item.paradigm.id} item={item} locale={locale} t={t} selected={selectedIds.has(item.paradigm.id)} onSelect={selectionMode ? () => setSelectedIds((current) => { const next = new Set(current); next.has(item.paradigm.id) ? next.delete(item.paradigm.id) : next.add(item.paradigm.id); return next }) : undefined} selectAriaLabel={t('paradigms.shelf.selectForFusion', { title: item.paradigm.title })} />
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
