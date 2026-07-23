'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { FolderGit2, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { FilterRail } from '@/components/hf/FilterRail'
import { SelectionActionBar } from '@/components/hf/SelectionActionBar'
import { CODESETS_ANALYSIS_POLL_INTERVAL_MS, shouldPollCodesetsList } from '@/lib/codesets-list-refresh'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { buildDraftHref } from '@/modules/paradigms/draft-navigation'
import { CodesetCard } from './_components/codeset-card'
import { CodesetFilterChips } from './_components/codeset-filter-chips'
import { CodesetToolbar } from './_components/codeset-toolbar'
import { enrichProject } from './_components/codeset-model'
import { NewCodesetDialog } from './_components/new-codeset-dialog'
import { useCodesetFilters } from './_components/use-codeset-filters'

// 视图端分批渲染：listAll 仍一次拉全量，首屏只渲染 60 条，「显示更多」每次追加 60 条。
const VISIBLE_BATCH_SIZE = 60

function ProjectsPageContent() {
    const { t } = useI18n()
    const router = useRouter()
    const searchParams = useSearchParams()
    const [newDialogOpen, setNewDialogOpen] = useState(false)
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
    const [visibleCount, setVisibleCount] = useState(VISIBLE_BATCH_SIZE)

    // /codesets/new 直达 URL 与 Cody 导航经服务端 redirect 落到 ?new=1，这里消费后清掉参数，
    // 避免刷新/回退重复弹窗。
    useEffect(() => {
        if (searchParams.get('new') === '1') {
            setNewDialogOpen(true)
            router.replace('/codesets', { scroll: false })
        }
    }, [searchParams, router])

    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.listAll({ page_size: 100 }),
        refetchInterval: (query) => (
            shouldPollCodesetsList(query.state.data)
                ? CODESETS_ANALYSIS_POLL_INTERVAL_MS
                : false
        ),
    })

    const projects = useMemo(() => (data?.projects || []).map(enrichProject), [data?.projects])
    const filters = useCodesetFilters(projects)

    // 筛选/排序任一变化（含 facet 勾选，chips key 完整覆盖）即把可见窗口重置回首批。
    const filterSignature = `${filters.query}${filters.sort}${filters.chips.map((chip) => chip.key).join(',')}`
    useEffect(() => {
        setVisibleCount(VISIBLE_BATCH_SIZE)
    }, [filterSignature])

    // ESC 退出圈选：清空选择并恢复常规模式。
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
        const assets = filters.filtered
            .filter((project) => selectedIds.has(project.id))
            .map((project) => ({
                asset_kind: 'codeset' as const,
                id: project.id,
                name: project.name,
                description: project.description ?? undefined,
            }))
        const result = buildDraftHref(assets, '/codesets')
        if (result.ok) {
            router.push(result.href)
        } else if (result.error !== 'empty-selection') {
            toast.error(t('paradigms.canvas.selectionHandoffError'))
        }
    }

    const newProjectButton = (
        <div className="ml-auto flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.actions.distill')}
        </Button>
        <Button
            size="sm"
            className="h-9 shrink-0 gap-1.5 rounded-full px-3.5"
            onClick={() => setNewDialogOpen(true)}
            data-testid="new-codeset-button"
        >
            <Plus className="h-4 w-4" />
            {t('layout.newProject')}
        </Button>
        </div>
    )

    if (isLoading) {
        return (
            <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
                <div className="hidden lg:col-span-3 lg:block">
                    <div className="mb-1 h-4 w-20 animate-pulse rounded bg-gray-100" />
                    <div className="space-y-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="border-b border-gray-100 py-3">
                                <div className="h-4 w-24 animate-pulse rounded bg-gray-100" />
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    <div className="h-6 w-16 animate-pulse rounded-lg bg-gray-100" />
                                    <div className="h-6 w-20 animate-pulse rounded-lg bg-gray-100" />
                                    <div className="h-6 w-14 animate-pulse rounded-lg bg-gray-100" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="space-y-4 lg:col-span-9">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="h-7 w-36 animate-pulse rounded bg-gray-100" />
                        <div className="h-9 min-w-0 flex-1 animate-pulse rounded-full bg-gray-100 sm:max-w-xs" />
                    </div>
                    <AssetGrid>
                        {Array.from({ length: 6 }).map((_, i) => (
                            <CardSkeleton key={i} />
                        ))}
                    </AssetGrid>
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <ErrorState
                title={t('projects.failedToLoad')}
                description={t('projects.loadErrorDescription')}
                error={error}
                onRetry={() => refetch()}
                retryLabel={t('common.retry')}
            />
        )
    }

    const visibleProjects = filters.filtered.slice(0, visibleCount)
    const remainingCount = filters.filtered.length - visibleProjects.length

    return (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            <NewCodesetDialog open={newDialogOpen} onOpenChange={setNewDialogOpen} />
            {filters.hasProjects ? (
                <FilterRail
                    title={filters.picker('filters')}
                    activeCount={filters.activeFilterCount}
                    sections={filters.filterSections}
                    clearLabel={filters.picker('clearN', { count: filters.activeFilterCount })}
                    onClear={filters.clearAll}
                    showCounts={false}
                    facetButtonClassName="leading-[24px]"
                    className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-[var(--topbar-h)] lg:max-h-[calc(100vh_-_var(--topbar-h))] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                />
            ) : null}

            <main className={cn('min-w-0', filters.hasProjects ? 'lg:col-span-9' : 'lg:col-span-12', selectionBarVisible && 'pb-28')}>
                <CodesetToolbar filters={filters} projectsTotal={projects.length} newProjectButton={newProjectButton} />

                {selectionMode ? (
                    <p
                        role="status"
                        aria-live="polite"
                        className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200"
                    >
                        {t('projects.selectionModeHint')}
                    </p>
                ) : null}

                {filters.hasProjects && filters.filtersOpen && (
                    <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                        <FilterRail
                            title={filters.picker('filters')}
                            activeCount={filters.activeFilterCount}
                            sections={filters.filterSections}
                            clearLabel={filters.picker('clearN', { count: filters.activeFilterCount })}
                            onClear={filters.clearAll}
                            showCounts={false}
                            facetButtonClassName="leading-[24px]"
                        />
                    </div>
                )}

                {filters.hasProjects ? (
                    <CodesetFilterChips
                        filters={filters}
                        removeLabel={filters.picker('removeFilter')}
                        clearAllLabel={filters.picker('clearAll')}
                    />
                ) : null}

                {filters.filtered.length === 0 ? (
                    <EmptyState
                        icon={<FolderGit2 className="h-10 w-10" />}
                        title={projects.length === 0 ? t('projects.emptyTitle') : t('projects.emptyMatched')}
                        description={projects.length === 0 ? t('projects.emptyCreate') : t('projects.emptyAdjust')}
                        action={
                            projects.length === 0 ? (
                                <Button
                                    size="sm"
                                    className="gap-1.5 rounded-full px-3.5"
                                    onClick={() => setNewDialogOpen(true)}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    {t('projects.createProject')}
                                </Button>
                            ) : undefined
                        }
                    />
                ) : (
                    <AssetGrid>
                        {visibleProjects.map((p) => (
                            <CodesetCard
                                key={p.id}
                                project={p}
                                noDesc={t('common.noDescription')}
                                selected={selectedIds.has(p.id)}
                                onToggleSelect={selectionMode ? () => setSelectedIds((current) => { const next = new Set(current); next.has(p.id) ? next.delete(p.id) : next.add(p.id); return next }) : undefined}
                            />
                        ))}
                    </AssetGrid>
                )}

                {remainingCount > 0 ? (
                    <div className="mt-4 flex justify-center">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setVisibleCount((count) => count + VISIBLE_BATCH_SIZE)}
                        >
                            {t('projects.showMore', { count: remainingCount })}
                        </Button>
                    </div>
                ) : null}
            </main>
            {selectionBarVisible ? (
                <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                    <SelectionActionBar
                        count={selectedIds.size}
                        label={t('projects.selectionBarLabel')}
                        clearLabel={t('cards.common.clearSelection')}
                        formatCount={(count) => t('projects.selectedCount', { count })}
                        onClear={() => setSelectedIds(new Set())}
                        primaryAction={
                            <Button size="sm" onClick={extractParadigm}>
                                <Sparkles className="mr-1.5 h-3.5 w-3.5" />{t('paradigms.soulStrip.extract')}
                            </Button>
                        }
                        className="w-fit shadow-lg"
                    />
                </div>
            ) : null}
        </div>
    )
}

export default function ProjectsPage() {
    // useSearchParams 需要 Suspense 边界（与 tasks/all、login 页同一惯例）。
    return (
        <Suspense>
            <ProjectsPageContent />
        </Suspense>
    )
}
