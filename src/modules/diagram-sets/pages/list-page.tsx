'use client'

/**
 * /diagram-sets — 我的图 + 图范式 双视图页
 *
 * Tab「图」：当前用户图库 scope=mine 列表（不混入公共内置样例）
 *           包含：DiagramDetailDrawer + 发布/fork 抽屉
 *           + Phase C1 只读汇聚（codeset Space 图文件）
 * Tab「图范式」：DiagramParadigmWorkspace（图范式管理 + 蒸馏工作台）
 */

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { GitFork, Layers, Plus, Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
    useDiagramSets,
    type DiagramSetRow,
} from '@/components/draw/hooks/useDiagramSets'
import { DiagramDetailDrawer } from '../components/DiagramDetailDrawer'
import { useI18n } from '@/lib/i18n'
import { api, type SpaceFileItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiagramParadigmWorkspace } from '@/components/diagram-paradigm/DiagramParadigmWorkspace'
import { ParadigmSpaceFlip } from '@/components/paradigms'
import { FilterRail } from '@/components/hf/FilterRail'
import { useDiagramSetsQuery } from './_components/use-diagram-sets-query'
import { useDiagramSetsFacets } from './_components/use-diagram-sets-filters'
import { DiagramSetsToolbar } from './_components/DiagramSetsToolbar'
import { DiagramSetsFilterChips } from './_components/DiagramSetsFilterChips'
import { DiagramSkeletonMasonry, DiagramMasonry } from './_components/DiagramMasonryGrid'
import { SpaceDiagramSection } from './_components/SpaceDiagramSection'
import { EmptyMine } from './_components/DiagramSetsEmptyState'

export default function DiagramSetsPage() {
    const { locale } = useI18n()
    const zh = locale === 'zh'

    const [activeView, setActiveView] = useState<'diagrams' | 'paradigms'>('diagrams')
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)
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

    const hidePageChrome = activeView === 'paradigms' && paradigmWorkbenchActive
    const countText =
        sortedItems.length === total
            ? String(total)
            : `${sortedItems.length} / ${total}`
    const headerAction = (
        <div className="flex gap-2"><ParadigmSpaceFlip kind="diagram" active="instances" /><Button size="sm" variant="outline" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}><Sparkles className="mr-1 h-3.5 w-3.5" />{selectionMode ? (zh ? '取消' : 'Cancel') : (zh ? '圈选' : 'Select')}</Button><Link href="/studio">
            <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                <Plus className="h-3.5 w-3.5" />
                {zh ? '新建图' : 'New diagram'}
            </Button>
        </Link></div>
    )

    return (
        <Tabs
            value={activeView}
            onValueChange={(value) => setActiveView(value as 'diagrams' | 'paradigms')}
            className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white text-foreground"
        >
            {activeView === 'paradigms' && !hidePageChrome && (
                <div className="border-b border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950">
                    <div className="container mx-auto px-4 py-4">
                        <TabsList className="bg-neutral-100/80">
                            <TabsTrigger value="diagrams" className="gap-1.5">
                                <Layers className="h-3.5 w-3.5" />
                                {zh ? '图' : 'Diagrams'}
                            </TabsTrigger>
                            <TabsTrigger value="paradigms" className="gap-1.5">
                                <GitFork className="h-3.5 w-3.5" />
                                {zh ? '图范式' : 'Diagram Paradigms'}
                            </TabsTrigger>
                        </TabsList>
                    </div>
                </div>
            )}

            <TabsContent value="diagrams" className="mt-0 min-h-0 flex-1 overflow-y-auto bg-white lg:overflow-hidden dark:bg-gray-950">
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

                    <main className="min-w-0 lg:col-span-9 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
                        <DiagramSetsToolbar
                            zh={zh}
                            countText={countText}
                            filters={filters}
                            onShowParadigms={() => setActiveView('paradigms')}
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
                            <div className="rounded-xl border border-gray-100 bg-gray-50 p-6 dark:border-gray-800 dark:bg-gray-900">
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{zh ? '无法连接后端。' : 'Couldn’t reach the backend.'}</p>
                                <p className="mt-1 break-all text-xs text-gray-400">{error}</p>
                                <button onClick={refetch} className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">
                                    {zh ? '重试' : 'Retry'}
                                </button>
                            </div>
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
            </TabsContent>

            <TabsContent
                value="paradigms"
                className={paradigmWorkbenchActive ? 'mt-0 min-h-0 flex-1' : 'mt-0 min-h-0 flex-1 overflow-y-auto bg-white py-6 dark:bg-gray-950'}
            >
                {paradigmWorkbenchActive ? (
                    <DiagramParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                ) : (
                    <div className="container mx-auto px-4">
                        <DiagramParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                    </div>
                )}
            </TabsContent>

            <DiagramDetailDrawer
                diagram={detail}
                open={!!detail}
                onClose={() => setDetailId(null)}
                onChanged={refetch}
                onDeleted={refetch}
            />
            {selectionMode && selectedIds.size > 0 ? <div className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 shadow-lg"><span className="text-sm font-medium">{zh ? `已圈选 ${selectedIds.size} 个资产` : `${selectedIds.size} assets selected`}</span><Button size="sm" onClick={() => router.push(`/paradigms/draft?assets=${encodeURIComponent(JSON.stringify(sortedItems.filter((diagram) => selectedIds.has(diagram.id)).map((diagram) => ({ asset_kind: 'diagram', id: diagram.id, name: diagram.name, description: diagram.description || diagram.source.slice(0, 240) }))))}`)}><Sparkles className="mr-1.5 h-3.5 w-3.5" />{zh ? '✦ 提取范式' : '✦ Extract paradigm'}</Button></div> : null}
        </Tabs>
    )
}
