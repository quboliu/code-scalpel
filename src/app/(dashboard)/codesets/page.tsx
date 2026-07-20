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
import { FilterRail } from '@/components/hf/FilterRail'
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

function ProjectsPageContent() {
    const { t } = useI18n()
    const router = useRouter()
    const searchParams = useSearchParams()
    const [newDialogOpen, setNewDialogOpen] = useState(false)
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    // /codesets/new 直达 URL 与 Cody 导航经服务端 redirect 落到 ?new=1，这里消费后清掉参数，
    // 避免刷新/回退重复弹窗。
    useEffect(() => {
        if (searchParams.get('new') === '1') {
            setNewDialogOpen(true)
            router.replace('/codesets', { scroll: false })
        }
    }, [searchParams, router])

    const { data, isLoading, error } = useQuery({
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
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {t('projects.failedToLoad')}
            </div>
        )
    }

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
                    className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                />
            ) : null}

            <main className={cn('min-w-0', filters.hasProjects ? 'lg:col-span-9' : 'lg:col-span-12', selectionBarVisible && 'pb-28')}>
                <CodesetToolbar filters={filters} projectsTotal={projects.length} newProjectButton={newProjectButton} />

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
                        {filters.filtered.map((p) => (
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
            </main>
            {selectionBarVisible ? <div className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 shadow-lg"><span className="text-sm font-medium">{t('paradigms.canvas.selectedAssets', { count: selectedIds.size })}</span><Button size="sm" onClick={extractParadigm}><Sparkles className="mr-1.5 h-3.5 w-3.5" />{t('paradigms.soulStrip.extract')}</Button></div> : null}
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
