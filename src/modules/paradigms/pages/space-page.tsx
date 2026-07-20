'use client'

import { useQuery } from '@tanstack/react-query'
import { AlertCircle, GitCompareArrows, Search } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'

import {
    instanceListHref,
    ParadigmGlyph,
    ParadigmSpaceCard,
    ParadigmViewTitle,
} from '@/components/paradigms'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail } from '@/components/hf/FilterRail'
import { Button } from '@/components/ui/button'
import { api, type ParadigmAssetKind } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import { hydrateShelfItem } from '../model'
import { buildFusionHref } from '../fusion-navigation'
import {
    useParadigmSpaceFilters,
    type ParadigmSpaceSort,
} from './_components/use-paradigm-space-filters'

type Props = {
    kind: ParadigmAssetKind
}

/**
 * 范式镜像空间：与实例列表页互为翻转的「另一个空间」。
 * 同类资产的范式是页面主体，每个范式展开挂着它绑定的实例。
 */
export function ParadigmSpacePage({ kind }: Props) {
    const { locale, t } = useI18n()
    const router = useRouter()
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    // 与货架页共用同一 query key 形状（kind 固定即货架的 target_kind 过滤），跨页缓存互通。
    const spaceQuery = useQuery({
        queryKey: ['paradigms', 'shelf', kind, 'all'],
        queryFn: async () => {
            const response = await api.paradigms.list({
                target_kind: kind,
            })
            const items = await Promise.all(response.paradigms.map(hydrateShelfItem))
            return {
                total: response.total,
                items: items.sort((a, b) =>
                    new Date(b.paradigm.updated_at).getTime() - new Date(a.paradigm.updated_at).getTime(),
                ),
            }
        },
    })

    const items = spaceQuery.data?.items ?? []
    const kindLabel = t(`paradigms.targetKind.${kind}`)
    const {
        filterSections,
        activeFilterCount,
        clearAll,
        filtered,
        query,
        setQuery,
        sort,
        setSort,
        filtersOpen,
        setFiltersOpen,
    } = useParadigmSpaceFilters(items, kind)

    return (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            <FilterRail
                title={t('workbench.picker.filters')}
                activeCount={activeFilterCount}
                sections={filterSections}
                clearLabel={t('workbench.picker.clearN', { count: activeFilterCount })}
                onClear={clearAll}
                facetButtonClassName="leading-[24px]"
                className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
            />

            <main className="min-w-0 lg:col-span-9">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <ParadigmViewTitle
                        kind={kind}
                        active="paradigms"
                        instanceLabel={t(`paradigms.instanceLabel.${kind}`)}
                    />

                    <div className="relative min-w-0 flex-1 sm:max-w-xs">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                            placeholder={t('paradigms.filters.searchPlaceholder')}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                        />
                    </div>

                    <button type="button" onClick={() => setFiltersOpen((value) => !value)} className="btn rounded-full lg:hidden">
                        {t('workbench.picker.filters')}
                        {activeFilterCount > 0 && (
                            <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <label className="flex items-center gap-1.5 text-sm text-gray-500">
                        <span className="hidden sm:inline">{t('workbench.picker.sort')}</span>
                        <select
                            value={sort}
                            onChange={(event) => setSort(event.target.value as ParadigmSpaceSort)}
                            className="cs-select"
                        >
                            <option value="updated">{t('paradigms.filters.sortRecent')}</option>
                            <option value="links">{t('paradigms.filters.sortLinks')}</option>
                            <option value="title">{t('paradigms.filters.sortTitle')}</option>
                        </select>
                    </label>

                    <div className="ml-auto flex items-center gap-2">
                        <Button size="sm" variant="outline" className="h-8 rounded-full px-3.5" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}>
                            <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.actions.fuse')}
                        </Button>
                        {selectionMode ? <Button size="sm" className="h-8 rounded-full px-3.5" disabled={selectedIds.size < 2} onClick={() => { const result = buildFusionHref(Array.from(selectedIds), `/paradigms/${kind}`); if (result.ok) { router.push(result.href) } else if (result.error !== 'empty-selection') { toast.error(t('paradigms.fusion.selectionHandoffError')) } }}>
                            {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                        </Button> : null}
                    </div>
                </div>

                {filtersOpen && (
                    <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                        <FilterRail
                            title={t('workbench.picker.filters')}
                            activeCount={activeFilterCount}
                            sections={filterSections}
                            clearLabel={t('workbench.picker.clearN', { count: activeFilterCount })}
                            onClear={clearAll}
                            facetButtonClassName="leading-[24px]"
                        />
                    </div>
                )}

                {spaceQuery.isLoading ? (
                    <AssetGrid>
                        {Array.from({ length: 6 }, (_, index) => <CardSkeleton key={index} />)}
                    </AssetGrid>
                ) : spaceQuery.isError ? (
                    <EmptyState
                        icon={<AlertCircle className="h-9 w-9" />}
                        title={t('paradigms.shelf.errorTitle')}
                        description={spaceQuery.error instanceof Error ? spaceQuery.error.message : t('paradigms.shelf.errorDescription')}
                        action={<Button size="sm" onClick={() => spaceQuery.refetch()}>{t('paradigms.actions.retry')}</Button>}
                    />
                ) : items.length === 0 ? (
                    <EmptyState
                        icon={<ParadigmGlyph className="text-[40px] leading-none" />}
                        title={t('paradigms.space.emptyTitle', { kind: kindLabel })}
                        description={t('paradigms.space.emptyDescription')}
                        action={(
                            <Button asChild size="sm" className="gap-1.5 rounded-full px-3.5">
                                <Link href={instanceListHref(kind)}>{t('paradigms.space.emptyAction', { kind: kindLabel })}</Link>
                            </Button>
                        )}
                    />
                ) : filtered.length === 0 ? (
                    <EmptyState
                        icon={<ParadigmGlyph className="text-[40px] leading-none" />}
                        title={t('paradigms.filters.emptyMatched')}
                        action={(
                            <Button size="sm" variant="outline" onClick={() => { clearAll(); setQuery('') }}>
                                {t('workbench.picker.clearFilters')}
                            </Button>
                        )}
                    />
                ) : (
                    <AssetGrid>
                        {filtered.map((item) => (
                            <ParadigmSpaceCard
                                key={item.paradigm.id}
                                item={item}
                                locale={locale}
                                t={t}
                                selected={selectedIds.has(item.paradigm.id)}
                                onSelect={selectionMode ? () => setSelectedIds((current) => { const next = new Set(current); next.has(item.paradigm.id) ? next.delete(item.paradigm.id) : next.add(item.paradigm.id); return next }) : undefined}
                                selectAriaLabel={t('paradigms.shelf.selectForFusion', { title: item.paradigm.title })}
                            />
                        ))}
                    </AssetGrid>
                )}
            </main>
        </div>
    )
}
