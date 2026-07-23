'use client'

/**
 * /diagram-sets — 我的图列表页
 *
 * 当前用户图库 scope=mine 列表（不混入公共内置样例），包含：
 * DiagramDetailDrawer + 发布/fork 抽屉 + Phase C1 只读汇聚（codeset Space 图文件）。
 * 范式入口融入工具栏标题位（旧「图范式」Tab 已随 202607160307 收编删除）。
 *
 * T8-F：瀑布流/列表双视图（列表为 a11y 替代，瀑布流仍为默认）、page 累积分页
 * （修复 pageSize=200 硬编码导致第 201 条起不可达）、SelectionActionBar 圈选操作条
 * 与 aria-live 提示横幅、高度魔数改消费 --topbar-h。
 */

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LayoutGrid, List, Plus, Sparkles } from 'lucide-react'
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
import { SelectionActionBar } from '@/components/hf/SelectionActionBar'
import { buildDraftHref } from '@/modules/paradigms/draft-navigation'
import { useDiagramSetsQuery } from './_components/use-diagram-sets-query'
import { useDiagramSetsFacets } from './_components/use-diagram-sets-filters'
import { DiagramSetsToolbar } from './_components/DiagramSetsToolbar'
import { DiagramSetsFilterChips } from './_components/DiagramSetsFilterChips'
import { DiagramListView, DiagramSkeletonMasonry, DiagramMasonry } from './_components/DiagramMasonryGrid'
import { SpaceDiagramSection } from './_components/SpaceDiagramSection'
import { EmptyMine } from './_components/DiagramSetsEmptyState'

const PAGE_SIZE = 200
// 稳定的空数组引用：筛选 key 失配那一帧渲染期的 earlier 回退值，
// 避免每次渲染新建 [] 导致 allItems 的 useMemo 依赖引用抖动（react-hooks 警告根治）。
const EMPTY_ROWS: DiagramSetRow[] = []

export default function DiagramSetsPage() {
    const { locale, t } = useI18n()
    const zh = locale === 'zh'

    const [detailId, setDetailId] = useState<string | null>(null)
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
    const [view, setView] = useState<'masonry' | 'list'>('masonry')

    const query = useDiagramSetsQuery()
    // 服务端筛选语义（q/engine/sourceKind/tags）变化时必须回到第 1 页并丢弃已累积页。
    const filterKey = `${query.q.trim()}|${query.engine}|${query.sourceKind}|${query.selectedTags.join(',')}`
    const [pagination, setPagination] = useState<{ key: string; page: number; earlier: DiagramSetRow[] }>({
        key: filterKey,
        page: 1,
        earlier: [],
    })
    // 渲染期同步重置（React adjusting-state-during-render 模式），避免旧累积页与新筛选短暂混排。
    if (pagination.key !== filterKey) {
        setPagination({ key: filterKey, page: 1, earlier: [] })
    }
    const page = pagination.key === filterKey ? pagination.page : 1
    const earlierItems = pagination.key === filterKey ? pagination.earlier : EMPTY_ROWS

    const { items, total, loading, error, refetch } = useDiagramSets({
        q: query.q.trim() || undefined,
        engine: query.engine || undefined,
        sourceKind: (query.sourceKind as 'builtin' | 'user' | 'ai_generated' | undefined) || undefined,
        tags: query.selectedTags.length ? query.selectedTags : undefined,
        scope: 'mine',
        page,
        pageSize: PAGE_SIZE,
    })

    // 累积已加载页：earlier = 第 1..page-1 页快照，items = 当前页；
    // 点击「加载更多」时先把当前页并入快照再翻页，因此是累积而非覆盖。
    const allItems = useMemo(
        () => (page === 1 ? items : [...earlierItems, ...items]),
        [page, earlierItems, items],
    )
    const hasMore = allItems.length < total

    const loadMore = () => {
        if (loading || error || !hasMore) return
        setPagination((current) => ({
            ...current,
            page: current.page + 1,
            earlier: [...current.earlier, ...items],
        }))
    }

    // 回到第 1 页重取（错误重试 / 抽屉变更 / 删除 / reindex 统一走它，避免旧页快照滞留）。
    const reload = () => {
        setPagination((current) => ({ ...current, page: 1, earlier: [] }))
        refetch()
    }

    const filters = useDiagramSetsFacets(allItems, query, zh)
    const { sortedItems, activeFilterCount, filterSections, clearAllFilters } = filters

    const detail: DiagramSetRow | null = detailId
        ? allItems.find((diagram) => diagram.id === detailId) ?? null
        : null

    const router = useRouter()
    const spaceDiagramQuery = useQuery({
        queryKey: ['space-my-files-diagrams'],
        queryFn: () => api.space.listMyFiles({ kinds: 'graphviz,drawio,excalidraw,d2,svg', page_size: 50 }),
    })
    const spaceDiagramFiles: SpaceFileItem[] = spaceDiagramQuery.data?.items || []

    // 圈选模式 ESC 退出（与 /codesets 同一交互契约）。
    useEffect(() => {
        if (!selectionMode) return
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setSelectionMode(false)
                setSelectedIds(new Set())
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [selectionMode])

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

    const toggleSelect = (diagram: DiagramSetRow) =>
        setSelectedIds((current) => {
            const next = new Set(current)
            if (next.has(diagram.id)) next.delete(diagram.id)
            else next.add(diagram.id)
            return next
        })

    const countText =
        sortedItems.length === total
            ? String(total)
            : `${sortedItems.length} / ${total}`
    const headerAction = (
        <div className="flex flex-wrap items-center gap-2">
            <div
                role="group"
                aria-label={t('diagrams.viewToggle')}
                className="flex items-center rounded-full border border-gray-200 p-0.5 dark:border-gray-700"
            >
                <button
                    type="button"
                    aria-pressed={view === 'masonry'}
                    onClick={() => setView('masonry')}
                    className={cn(
                        'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs',
                        view === 'masonry'
                            ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                            : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-100',
                    )}
                >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    {t('diagrams.viewMasonry')}
                </button>
                <button
                    type="button"
                    aria-pressed={view === 'list'}
                    onClick={() => setView('list')}
                    className={cn(
                        'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs',
                        view === 'list'
                            ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                            : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-100',
                    )}
                >
                    <List className="h-3.5 w-3.5" />
                    {t('diagrams.viewList')}
                </button>
            </div>
            <Button size="sm" variant="outline" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}><Sparkles className="mr-1 h-3.5 w-3.5" />{t(selectionMode ? 'paradigms.actions.cancel' : 'paradigms.actions.distill')}</Button>
            <Link href="/studio">
                <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                    <Plus className="h-3.5 w-3.5" />
                    {zh ? '新建图' : 'New diagram'}
                </Button>
            </Link>
        </div>
    )

    return (
        <div className="flex h-[calc(100vh_-_var(--topbar-h))] min-h-0 flex-col overflow-hidden bg-white text-foreground">
            <div className="mt-0 min-h-0 flex-1 overflow-y-auto bg-white lg:overflow-hidden dark:bg-gray-950">
                <div className="min-h-0 lg:grid lg:h-full lg:grid-cols-12 lg:items-start lg:gap-6">
                    <FilterRail
                        title={zh ? '筛选' : 'Filters'}
                        activeCount={activeFilterCount}
                        sections={filterSections}
                        clearLabel={zh ? '清除' : 'Clear'}
                        onClear={clearAllFilters}
                        facetButtonClassName="leading-[24px]"
                        className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-[var(--topbar-h)] lg:max-h-[calc(100vh_-_var(--topbar-h))] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                    />

                    <main className={cn('min-w-0 lg:col-span-9 lg:max-h-[calc(100vh_-_var(--topbar-h))] lg:overflow-y-auto lg:overscroll-contain lg:pr-1', selectionBarVisible && 'pb-28')}>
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

                        {selectionMode ? (
                            <p
                                role="status"
                                aria-live="polite"
                                className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200"
                            >
                                {t('diagrams.selectionModeHint')}
                            </p>
                        ) : null}

                        {loading && allItems.length === 0 ? (
                            <DiagramSkeletonMasonry />
                        ) : error ? (
                            <ErrorState
                                variant="page"
                                title={t('diagrams.backendError')}
                                description={t('diagrams.loadErrorDescription')}
                                error={error}
                                onRetry={reload}
                                retryLabel={t('diagrams.retry')}
                            />
                        ) : allItems.length === 0 ? (
                            <EmptyMine locale={locale} hasSpaceFiles={spaceDiagramFiles.length > 0} />
                        ) : view === 'list' ? (
                            <DiagramListView
                                items={sortedItems}
                                listLabel={t('diagrams.listLabel')}
                                onOpen={(diagram) => setDetailId(diagram.id)}
                                selectedIds={selectedIds}
                                onToggleSelect={selectionMode ? toggleSelect : undefined}
                            />
                        ) : (
                            <DiagramMasonry
                                items={sortedItems}
                                onOpen={(diagram) => setDetailId(diagram.id)}
                                onReindex={async (diagram) => {
                                    const { reindexDiagramSet } = await import(
                                        '@/components/draw/hooks/useDiagramSets'
                                    )
                                    await reindexDiagramSet(diagram.id).catch(() => {})
                                    // T8-F：状态驱动刷新证据不足 —— reindex 仅返回 {job_id,status}，
                                    // 前端无任何既有调用证明该 job_id 可由 /jobs/{id} 查询，
                                    // 也无文档化的终态枚举可轮询，故保留既有 1500ms 延时 refetch。
                                    setTimeout(reload, 1500)
                                }}
                                selectedIds={selectedIds}
                                onToggleSelect={selectionMode ? toggleSelect : undefined}
                            />
                        )}

                        {!error && hasMore && allItems.length > 0 ? (
                            <div className="mt-4 flex items-center justify-center gap-3">
                                <span className="text-xs text-gray-400">{allItems.length} / {total}</span>
                                <Button size="sm" variant="outline" disabled={loading} onClick={loadMore}>
                                    {t('diagrams.loadMore')}
                                </Button>
                            </div>
                        ) : null}

                        <SpaceDiagramSection
                            files={spaceDiagramFiles}
                            total={spaceDiagramQuery.data?.total}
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
                onChanged={reload}
                onDeleted={reload}
            />
            {selectionBarVisible ? (
                <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                    <SelectionActionBar
                        count={selectedIds.size}
                        label={t('diagrams.selectionBarLabel')}
                        clearLabel={t('cards.common.clearSelection')}
                        formatCount={(count) => t('diagrams.selectedCount', { count })}
                        primaryAction={
                            <Button size="sm" onClick={extractParadigm}>
                                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                                {t('diagrams.extractParadigm')}
                            </Button>
                        }
                        onClear={() => setSelectedIds(new Set())}
                        className="w-fit"
                    />
                </div>
            ) : null}
        </div>
    )
}
