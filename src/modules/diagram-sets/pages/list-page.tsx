'use client'

/**
 * /diagram-sets — 我的图列表页
 *
 * 当前用户图库 scope=mine 列表（不混入公共内置样例），包含：
 * DiagramDetailDrawer + 发布/fork 抽屉 + Phase C1 只读汇聚（codeset Space 图文件）。
 * 范式入口融入工具栏标题位（旧「图范式」Tab 已随 202607160307 收编删除）。
 */

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
    useDiagramSets,
    type DiagramSetRow,
} from '@/components/draw/hooks/useDiagramSets'
import { DiagramDetailDrawer } from '../components/DiagramDetailDrawer'
import { useI18n } from '@/lib/i18n'
import { api, type SpaceFileItem } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/hf/ErrorState'
import { FilterRail } from '@/components/hf/FilterRail'
import { buildDraftHref } from '@/modules/paradigms/draft-navigation'
import { useDiagramSetsQuery } from './_components/use-diagram-sets-query'
import { useDiagramSetsFacets } from './_components/use-diagram-sets-filters'
import { DiagramSetsToolbar } from './_components/DiagramSetsToolbar'
import { DiagramSetsFilterChips } from './_components/DiagramSetsFilterChips'
import { DiagramSkeletonMasonry, DiagramMasonry } from './_components/DiagramMasonryGrid'
import { SpaceDiagramSection } from './_components/SpaceDiagramSection'
import { EmptyMine } from './_components/DiagramSetsEmptyState'

export default function DiagramSetsPage() {
    const { locale, t } = useI18n()
    const zh = locale === 'zh'

    const [detailId, setDetailId] = useState<string | null>(null)
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    const query = useDiagramSetsQuery()
    const { items, total, loading, error, refetch } = useDiagramSets({
        q: query.q.trim() || undefined,
        engine: query.engine || undefined,
        sourceKind: (query.sourceKind as 'builtin' | 'user' | 'ai_generated' | undefined) || undefined,
        tags: query.selectedTags.length ? query.selectedTags : undefined,
        scope: 'mine',
        pageSize: 200,
    })

    const filters = useDiagramSetsFacets(items, query, zh)
    const { sortedItems, activeFilterCount, filterSections, clearAllFilters } = filters

    const detail: DiagramSetRow | null = detailId
        ? items.find((diagram) => diagram.id === detailId) ?? null
        : null

    const router = useRouter()
    const spaceDiagramQuery = useQuery({
        queryKey: ['space-my-files-diagrams'],
        queryFn: () => api.space.listMyFiles({ kinds: 'graphviz,drawio,excalidraw,d2,svg', page_size: 50 }),
    })
    const spaceDiagramFiles: SpaceFileItem[] = spaceDiagramQuery.data?.items || []

    const selectionBarVisible = selectionMode && selectedIds.size > 0
    // T4-B：短选择走 ?assets= 深链，超 URL 预算走 selection_key handoff；
    // storage 不可用时只报错，不导航、不清空已选项。
    const extractParadigm = () => {
        const assets = sortedItems
            .filter((diagram) => selectedIds.has(diagram.id))
            .map((diagram) => ({
                asset_kind: 'diagram' as const,
                id: diagram.id,
                name: diagram.name,
                description: diagram.description || diagram.source.slice(0, 240),
            }))
        const result = buildDraftHref(assets, '/diagram-sets')
        if (result.ok) {
            router.push(result.href)
        } else if (result.error !== 'empty-selection') {
            toast.error(t('paradigms.canvas.selectionHandoffError'))
        }
    }

    const countText =
        sortedItems.length === total
            ? String(total)
            : `${sortedItems.length} / ${total}`
    const headerAction = (
        <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}><Sparkles className="mr-1 h-3.5 w-3.5" />{t(selectionMode ? 'paradigms.actions.cancel' : 'paradigms.actions.distill')}</Button><Link href="/studio">
            <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                <Plus className="h-3.5 w-3.5" />
                {zh ? '新建图' : 'New diagram'}
            </Button>
        </Link></div>
    )

    return (
        <div className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white text-foreground">
            <div className="mt-0 min-h-0 flex-1 overflow-y-auto bg-white lg:overflow-hidden dark:bg-gray-950">
                <div className="min-h-0 lg:grid lg:h-full lg:grid-cols-12 lg:items-start lg:gap-6">
                    <FilterRail
                        title={zh ? '筛选' : 'Filters'}
                        activeCount={activeFilterCount}
                        sections={filterSections}
                        clearLabel={zh ? '清除' : 'Clear'}
                        onClear={clearAllFilters}
                        facetButtonClassName="leading-[24px]"
                        className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                    />

                    <main className={cn('min-w-0 lg:col-span-9 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1', selectionBarVisible && 'pb-28')}>
                        <DiagramSetsToolbar
                            zh={zh}
                            countText={countText}
                            filters={filters}
                            headerAction={headerAction}
                        />

                        {filters.filtersOpen && (
                            <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                                <FilterRail
                                    title={zh ? '筛选' : 'Filters'}
                                    activeCount={activeFilterCount}
                                    sections={filterSections}
                                    clearLabel={zh ? '清除' : 'Clear'}
                                    onClear={clearAllFilters}
                                    facetButtonClassName="leading-[24px]"
                                />
                            </div>
                        )}

                        <DiagramSetsFilterChips zh={zh} filters={filters} />

                        {loading && items.length === 0 ? (
                            <DiagramSkeletonMasonry />
                        ) : error ? (
                            <ErrorState
                                variant="page"
                                title={t('diagrams.backendError')}
                                error={error}
                                onRetry={refetch}
                                retryLabel={t('diagrams.retry')}
                            />
                        ) : items.length === 0 ? (
                            <EmptyMine locale={locale} hasSpaceFiles={spaceDiagramFiles.length > 0} />
                        ) : (
                            <DiagramMasonry
                                items={sortedItems}
                                onOpen={(diagram) => setDetailId(diagram.id)}
                                onReindex={async (diagram) => {
                                    const { reindexDiagramSet } = await import(
                                        '@/components/draw/hooks/useDiagramSets'
                                    )
                                    await reindexDiagramSet(diagram.id).catch(() => {})
                                    setTimeout(refetch, 1500)
                                }}
                                selectedIds={selectedIds}
                                onToggleSelect={selectionMode ? (diagram) => setSelectedIds((current) => { const next = new Set(current); next.has(diagram.id) ? next.delete(diagram.id) : next.add(diagram.id); return next }) : undefined}
                            />
                        )}

                        <SpaceDiagramSection
                            files={spaceDiagramFiles}
                            isLoading={spaceDiagramQuery.isLoading}
                            locale={locale}
                            onOpen={(file) => router.push(`/codesets/${file.project_id}/space`)}
                        />
                    </main>
                </div>
            </div>

            <DiagramDetailDrawer
                diagram={detail}
                open={!!detail}
                onClose={() => setDetailId(null)}
                onChanged={refetch}
                onDeleted={refetch}
            />
            {selectionBarVisible ? <div className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 shadow-lg"><span className="text-sm font-medium">{zh ? `已圈选 ${selectedIds.size} 个资产` : `${selectedIds.size} assets selected`}</span><Button size="sm" onClick={extractParadigm}><Sparkles className="mr-1.5 h-3.5 w-3.5" />{zh ? '✦ 提取范式' : '✦ Extract paradigm'}</Button></div> : null}
        </div>
    )
}
