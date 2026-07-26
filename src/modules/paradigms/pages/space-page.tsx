'use client'

import { useQuery } from '@tanstack/react-query'
import { AlertCircle, ArrowUpRight, GitCompareArrows } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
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
import { SearchInput } from '@/components/hf/SearchInput'
import { SelectionActionBar } from '@/components/hf/SelectionActionBar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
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

/* T8-J / P21—P23（仅桌面）：
   P21 #1 顶部工具行收编 canonical SearchInput + token 化排序 Select；
   P21 #2 SelectionActionBar 文档流复用（真实计数/清除/<2 disabled/aria-pressed 模式开关）；
   P21 #4 非空态页头「提取范式」次级入口 → 真实实例列表；
   P21 #5 facet 按 kind 声明式注册（见 hook）；P21 #6 FilterRail 消费 --topbar-h；
   P22 #5 / P23 #4 提取入口三 kind 语义一致；P22 #6 / P23 #6 空态引导按 kind 精准指向。
   queryKey 形状与 buildFusionHref 的 href/error 契约保持不变。 */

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

    // 搜索/筛选/排序改变后，选择集合只保留当前可见 id——不留下隐藏的融合选择。
    const visibleIdSet = useMemo(() => new Set(filtered.map((item) => item.paradigm.id)), [filtered])
    useEffect(() => {
        setSelectedIds((current) => {
            if (current.size === 0) return current
            let changed = false
            const next = new Set<string>()
            for (const id of current) {
                if (visibleIdSet.has(id)) next.add(id)
                else changed = true
            }
            return changed ? next : current
        })
    }, [visibleIdSet])

    const toggleSelected = (id: string) => {
        setSelectedIds((current) => {
            const next = new Set(current)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    // 融合导航语义与既有错误路径保持不变（至少两项；storage 失败 toast，不导航不清空）。
    const handleFuseSelected = () => {
        const result = buildFusionHref(Array.from(selectedIds), `/paradigms/${kind}`)
        if (result.ok) {
            router.push(result.href)
        } else if (result.error !== 'empty-selection') {
            toast.error(t('paradigms.fusion.selectionHandoffError'))
        }
    }

    return (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            <FilterRail
                title={t('workbench.picker.filters')}
                activeCount={activeFilterCount}
                sections={filterSections}
                clearLabel={t('workbench.picker.clearN', { count: activeFilterCount })}
                onClear={clearAll}
                facetButtonClassName="leading-[24px]"
                className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-[var(--topbar-h)] lg:max-h-[calc(100vh_-_var(--topbar-h))] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
            />

            <main className="min-w-0 lg:col-span-9">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <ParadigmViewTitle
                        kind={kind}
                        active="paradigms"
                        instanceLabel={t(`paradigms.instanceLabel.${kind}`)}
                    />

                    <div className="w-56 max-w-full">
                        <SearchInput
                            value={query}
                            onChange={setQuery}
                            aria-label={t('paradigms.shelf.searchLabel')}
                            clearLabel={t('paradigms.shelf.clearSearch')}
                            placeholder={t('paradigms.filters.searchPlaceholder')}
                            className="h-9 rounded-full border-gray-200 bg-white text-sm shadow-sm"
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

                    <div className="w-40 max-w-full">
                        <Select
                            aria-label={t('paradigms.shelf.sortLabel')}
                            value={sort}
                            onChange={(event) => setSort(event.target.value as ParadigmSpaceSort)}
                            className="h-9 rounded-full border-gray-200 bg-white py-1 pl-3.5 text-sm shadow-sm"
                        >
                            <option value="updated">{t('paradigms.filters.sortRecent')}</option>
                            <option value="links">{t('paradigms.filters.sortLinks')}</option>
                            <option value="title">{t('paradigms.filters.sortTitle')}</option>
                        </Select>
                    </div>

                    <div className="ml-auto flex items-center gap-2">
                        {items.length > 0 ? (
                            <Button asChild size="sm" variant="ghost" className="h-8 rounded-full px-3 text-gray-500">
                                <Link href={instanceListHref(kind)}>
                                    {t('paradigms.space.extractAction')}
                                    <ArrowUpRight aria-hidden className="ml-1 h-3.5 w-3.5" />
                                </Link>
                            </Button>
                        ) : null}
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full px-3.5"
                            aria-pressed={selectionMode}
                            onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}
                        >
                            <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.actions.fuse')}
                        </Button>
                    </div>
                </div>

                {/* 选择操作条：文档流内挂点（不做 fixed/sticky），有真实计数/清除/融合主操作。 */}
                {selectionMode && selectedIds.size > 0 ? (
                    <div className="mb-3">
                        <SelectionActionBar
                            count={selectedIds.size}
                            label={t('paradigms.shelf.selectionBarLabel')}
                            clearLabel={t('paradigms.shelf.clearSelection')}
                            formatCount={(count) => t('paradigms.shelf.selectedCount', { count })}
                            onClear={() => setSelectedIds(new Set())}
                            primaryAction={(
                                <Button size="sm" disabled={selectedIds.size < 2} onClick={handleFuseSelected}>
                                    {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                                </Button>
                            )}
                        />
                    </div>
                ) : null}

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
                        description={t(`paradigms.space.emptyGuidance.${kind}`)}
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
                        {filtered.map((item) => {
                            const selected = selectedIds.has(item.paradigm.id)
                            return (
                                <ParadigmSpaceCard
                                    key={item.paradigm.id}
                                    item={item}
                                    locale={locale}
                                    t={t}
                                    selected={selected}
                                    onSelect={selectionMode ? () => toggleSelected(item.paradigm.id) : undefined}
                                    selectAriaLabel={selected
                                        ? t('paradigms.shelf.deselectForFusion', { title: item.paradigm.title })
                                        : t('paradigms.shelf.selectForFusion', { title: item.paradigm.title })}
                                />
                            )
                        })}
                    </AssetGrid>
                )}
            </main>
        </div>
    )
}
