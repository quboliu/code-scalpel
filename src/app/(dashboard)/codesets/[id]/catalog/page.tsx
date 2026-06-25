'use client'

import { useState, useCallback, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { AlertTriangle, BookOpenText, Search, X } from 'lucide-react'
import { api, type CatalogEntity, type EntityRelation } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { GraphModuleNav } from '@/components/graph-module-nav'

const TYPE_COLORS: Record<string, string> = {
    Function: '#22c55e',
    Method: '#14b8a6',
    Package: '#7c3aed',
    Struct: '#0891b2',
    Interface: '#6366f1',
    Variable: '#e11d48',
    Constant: '#dc2626',
    TypeAlias: '#2563eb',
    Field: '#64748b',
    File: '#64748b',
}

const PAGE_SIZE = 20

export default function GraphDbCatalogPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const codesetId = params.id as string
    const zh = locale === 'zh'

    const labels = {
        summaryError: zh ? '加载实体目录失败' : 'Failed to load catalog summary',
        summaryErrorDesc: zh ? '请稍后重试，或确认图数据库分析已经完成。' : 'Try again later or confirm graph analysis has completed.',
        emptySummary: zh ? '该代码库暂无实体。' : 'No entities found in this codebase.',
        total: zh ? '总计' : 'Total',
        search: zh ? '搜索' : 'Search',
        clear: zh ? '清除' : 'Clear',
        entitiesError: zh ? '加载实体失败，请重试。' : 'Failed to load entities. Please try again.',
        name: zh ? '名称' : 'Name',
        qualifiedName: zh ? '限定名' : 'Qualified Name',
        file: zh ? '文件' : 'File',
        lines: zh ? '行号' : 'Lines',
        page: zh ? '页' : 'Page',
        of: zh ? '共' : 'of',
        results: zh ? '条结果' : 'results',
        prev: zh ? '上一页' : 'Prev',
        next: zh ? '下一页' : 'Next',
        relations: zh ? '实体关系' : 'Entity Relations',
        noRelationData: zh ? '暂无关系数据。' : 'No relation data available.',
        noRelations: zh ? '未发现关系。' : 'No relations found.',
        relationCount: zh ? '关系' : 'Relations',
    }

    const [selectedType, setSelectedType] = useState<string>('')
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [searchInput, setSearchInput] = useState('')
    const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null)

    const {
        data: summary,
        isLoading: summaryLoading,
        error: summaryError,
    } = useQuery({
        queryKey: ['catalog-summary', codesetId],
        queryFn: () => api.graph.catalogSummary(codesetId),
    })

    const activeType = selectedType || summary?.counts?.[0]?.type || ''

    const {
        data: entities,
        isLoading: entitiesLoading,
        error: entitiesError,
    } = useQuery({
        queryKey: ['catalog-entities', codesetId, activeType, page, search],
        queryFn: () =>
            api.graph.catalogEntities(codesetId, {
                type: activeType,
                page,
                page_size: PAGE_SIZE,
                search: search || undefined,
            }),
        enabled: !!activeType,
    })

    const {
        data: relations,
        isLoading: relationsLoading,
    } = useQuery({
        queryKey: ['entity-relations', codesetId, selectedEntityId],
        queryFn: () => api.graph.entityRelations(codesetId, selectedEntityId!),
        enabled: !!selectedEntityId,
    })

    const handleTypeSelect = useCallback((type: string) => {
        setSelectedType(type)
        setPage(1)
        setSearch('')
        setSearchInput('')
        setSelectedEntityId(null)
    }, [])

    const handleSearch = useCallback(() => {
        setSearch(searchInput)
        setPage(1)
    }, [searchInput])

    const handleSearchKeyDown = useCallback(
        (e: KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Enter') handleSearch()
        },
        [handleSearch]
    )

    const totalPages = entities ? Math.ceil(entities.total / PAGE_SIZE) : 0

    if (summaryError) {
        return (
            <div className="space-y-4">
                <GraphModuleNav codesetId={codesetId} />
                <EmptyState
                    icon={<AlertTriangle className="h-10 w-10" />}
                    title={labels.summaryError}
                    description={labels.summaryErrorDesc}
                />
            </div>
        )
    }

    if (summaryLoading) {
        return (
            <div className="space-y-4">
                <GraphModuleNav codesetId={codesetId} />
                <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                    <div className="hidden space-y-2 lg:block">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i} className="h-8 animate-pulse rounded-md bg-neutral-100" />
                        ))}
                    </div>
                    <div className="space-y-3">
                        <div className="h-9 animate-pulse rounded-full bg-neutral-100" />
                        {Array.from({ length: 6 }).map((_, i) => (
                            <CardSkeleton key={i} className="h-14" />
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    if (!summary || summary.counts.length === 0) {
        return (
            <div className="space-y-4">
                <GraphModuleNav codesetId={codesetId} />
                <EmptyState
                    icon={<BookOpenText className="h-10 w-10" />}
                    title={labels.emptySummary}
                    description={zh ? '上传或重新分析代码后，目录实体会显示在这里。' : 'After upload or re-analysis, catalog entities will appear here.'}
                />
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <GraphModuleNav codesetId={codesetId} />
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-black/[0.06] pb-3">
                <p className="max-w-3xl text-sm leading-6 text-neutral-500">{t('graphDb.catalogDesc')}</p>
                <Tag label={`${summary.total.toLocaleString()} ${labels.results}`} variant="neutral" />
            </div>

            <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:h-[calc(100vh-15rem)] lg:min-h-[520px]">
                <aside className="min-h-0 rounded-xl border border-black/[0.07] bg-white shadow-sm">
                    <ScrollArea className="h-full">
                        <div className="space-y-1 p-2">
                            {summary.counts.map(({ type, count }) => {
                                const isActive = type === activeType
                                const color = TYPE_COLORS[type] || '#94a3b8'
                                return (
                                    <button
                                        key={type}
                                        type="button"
                                        onClick={() => handleTypeSelect(type)}
                                        className={cn(
                                            'flex h-8 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-[13px] transition-colors',
                                            isActive
                                                ? 'bg-black text-white shadow-sm'
                                                : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                                        )}
                                    >
                                        <span className="flex min-w-0 items-center gap-2 truncate">
                                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                            <span className="truncate">{type}</span>
                                        </span>
                                        <span
                                            className={cn(
                                                'shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums',
                                                isActive ? 'bg-white/10 text-white' : 'bg-neutral-50 text-neutral-400'
                                            )}
                                        >
                                            {count}
                                        </span>
                                    </button>
                                )
                            })}
                            <div className="mt-2 flex items-center justify-between border-t border-black/[0.06] px-2 pt-3 text-xs text-neutral-500">
                                <span>{labels.total}</span>
                                <span className="font-mono tabular-nums">{summary.total.toLocaleString()}</span>
                            </div>
                        </div>
                    </ScrollArea>
                </aside>

                <main className="flex min-h-0 flex-col">
                    <div className="mb-3 flex flex-col gap-2 md:flex-row">
                        <div className="relative min-w-0 flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                            <Input
                                placeholder={zh ? `搜索 ${activeType}...` : `Search ${activeType}...`}
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                className="h-9 rounded-full border-black/[0.08] bg-neutral-50/70 pl-9 text-[13px] focus-visible:ring-black/[0.08]"
                            />
                        </div>
                        <div className="flex shrink-0 gap-2">
                            <Button className="rounded-full px-3.5" size="sm" onClick={handleSearch}>
                                {labels.search}
                            </Button>
                            {search && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="rounded-full border-black/[0.08] bg-white px-3.5"
                                    onClick={() => {
                                        setSearch('')
                                        setSearchInput('')
                                        setPage(1)
                                    }}
                                >
                                    {labels.clear}
                                </Button>
                            )}
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col gap-4 xl:flex-row">
                        <section className={cn('flex min-h-[360px] flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm', selectedEntityId ? 'xl:flex-1' : 'w-full')}>
                            {entitiesError ? (
                                <div className="m-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                                    {labels.entitiesError}
                                </div>
                            ) : entitiesLoading ? (
                                <div className="space-y-2 p-4">
                                    {Array.from({ length: 10 }).map((_, i) => (
                                        <Skeleton key={i} className="h-8 w-full" />
                                    ))}
                                </div>
                            ) : !entities || entities.items.length === 0 ? (
                                <EmptyState
                                    className="m-4 flex-1"
                                    icon={<Search className="h-9 w-9" />}
                                    title={search ? (zh ? `没有匹配 "${search}" 的 ${activeType} 实体。` : `No ${activeType} entities matching "${search}".`) : (zh ? `没有 ${activeType} 实体。` : `No ${activeType} entities found.`)}
                                />
                            ) : (
                                <>
                                    <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)_minmax(0,2fr)_80px] gap-2 border-b border-black/[0.06] bg-neutral-50/80 px-3 py-2 text-xs font-medium text-neutral-500">
                                        <span>{labels.name}</span>
                                        <span>{labels.qualifiedName}</span>
                                        <span>{labels.file}</span>
                                        <span className="text-right">{labels.lines}</span>
                                    </div>

                                    <ScrollArea className="min-h-0 flex-1">
                                        <div className="divide-y divide-black/[0.06]">
                                            {entities.items.map((entity: CatalogEntity) => {
                                                const isSelected = entity.element_id === selectedEntityId
                                                return (
                                                    <button
                                                        key={entity.element_id}
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedEntityId(
                                                                isSelected ? null : entity.element_id
                                                            )
                                                        }
                                                        className={cn(
                                                            'grid w-full grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)_minmax(0,2fr)_80px] gap-2 px-3 py-2 text-left text-sm transition-colors',
                                                            isSelected ? 'bg-neutral-100 text-neutral-950' : 'hover:bg-neutral-50/70'
                                                        )}
                                                    >
                                                        <span className="truncate font-medium text-neutral-950">
                                                            {entity.name}
                                                        </span>
                                                        <span className="truncate font-mono text-xs text-neutral-500">
                                                            {entity.qualified_name}
                                                        </span>
                                                        <span className="truncate text-xs text-neutral-500">
                                                            {entity.file}
                                                        </span>
                                                        <span className="text-right font-mono text-xs tabular-nums text-neutral-500">
                                                            {entity.start_line}-{entity.end_line}
                                                        </span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </ScrollArea>

                                    {totalPages > 1 && (
                                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] px-3 py-2">
                                            <span className="text-xs text-neutral-500">
                                                {labels.page} {page} {labels.of} {totalPages} ({entities.total.toLocaleString()} {labels.results})
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 rounded-full border-black/[0.08] px-2.5"
                                                    disabled={page <= 1}
                                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                                >
                                                    {labels.prev}
                                                </Button>
                                                {generatePageNumbers(page, totalPages).map((p, idx) =>
                                                    p === null ? (
                                                        <span
                                                            key={`ellipsis-${idx}`}
                                                            className="self-end px-1 text-xs text-neutral-400"
                                                        >
                                                            ...
                                                        </span>
                                                    ) : (
                                                        <Button
                                                            key={p}
                                                            variant={p === page ? 'primary' : 'outline'}
                                                            size="sm"
                                                            className="h-7 min-w-7 rounded-full px-2.5"
                                                            onClick={() => setPage(p)}
                                                        >
                                                            {p}
                                                        </Button>
                                                    )
                                                )}
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 rounded-full border-black/[0.08] px-2.5"
                                                    disabled={page >= totalPages}
                                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                                >
                                                    {labels.next}
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </section>

                        {selectedEntityId && (
                            <aside className="flex min-h-[360px] shrink-0 flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm xl:w-[360px]">
                                <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-4 py-3">
                                    <h3 className="truncate text-sm font-semibold text-neutral-950">{labels.relations}</h3>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 w-7 rounded-full p-0 text-neutral-500"
                                        aria-label={zh ? '关闭关系详情' : 'Close relations panel'}
                                        onClick={() => setSelectedEntityId(null)}
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </Button>
                                </div>

                                <ScrollArea className="min-h-0 flex-1">
                                    <div className="space-y-4 p-4">
                                        {relationsLoading ? (
                                            <div className="space-y-3">
                                                {Array.from({ length: 4 }).map((_, i) => (
                                                    <Skeleton key={i} className="h-12 w-full" />
                                                ))}
                                            </div>
                                        ) : !relations ? (
                                            <p className="text-sm text-neutral-500">
                                                {labels.noRelationData}
                                            </p>
                                        ) : (
                                            <>
                                                <div className="space-y-2 rounded-lg border border-black/[0.07] bg-neutral-50/70 p-3">
                                                    <p className="text-sm font-semibold text-neutral-950">
                                                        {relations.entity.name}
                                                    </p>
                                                    <p className="break-all font-mono text-xs text-neutral-500">
                                                        {relations.entity.qualified_name}
                                                    </p>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Tag
                                                            label={relations.entity.type}
                                                            variant="neutral"
                                                            style={{
                                                                borderColor: TYPE_COLORS[relations.entity.type] || '#94a3b8',
                                                                color: TYPE_COLORS[relations.entity.type] || '#94a3b8',
                                                            }}
                                                        />
                                                        <span className="text-xs text-neutral-500">
                                                            {relations.entity.file}:{relations.entity.start_line}-{relations.entity.end_line}
                                                        </span>
                                                    </div>
                                                </div>

                                                {relations.relations.length === 0 ? (
                                                    <p className="text-sm text-neutral-500">
                                                        {labels.noRelations}
                                                    </p>
                                                ) : (
                                                    <div className="space-y-2">
                                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                                                            {labels.relationCount} ({relations.relations.length})
                                                        </p>
                                                        {relations.relations.map(
                                                            (rel: EntityRelation, idx: number) => {
                                                                const targetColor =
                                                                    TYPE_COLORS[rel.target_type] || '#94a3b8'
                                                                return (
                                                                    <div
                                                                        key={`${rel.target_qualified_name}-${idx}`}
                                                                        className="space-y-1 rounded-lg border border-black/[0.07] bg-white p-2.5 text-xs"
                                                                    >
                                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                                            <span
                                                                                className={cn(
                                                                                    'font-mono font-semibold',
                                                                                    rel.direction === 'outgoing'
                                                                                        ? 'text-sky-600'
                                                                                        : 'text-violet-600'
                                                                                )}
                                                                            >
                                                                                {rel.direction === 'outgoing'
                                                                                    ? '->'
                                                                                    : '<-'}
                                                                            </span>
                                                                            <Tag label={rel.relation_type} variant="neutral" className="h-4 px-1.5 text-[10px]" />
                                                                            <Tag
                                                                                label={rel.target_type}
                                                                                variant="neutral"
                                                                                className="h-4 px-1.5 text-[10px]"
                                                                                style={{
                                                                                    borderColor: targetColor,
                                                                                    color: targetColor,
                                                                                }}
                                                                            />
                                                                        </div>
                                                                        <p className="truncate font-medium text-neutral-950">
                                                                            {rel.target_name}
                                                                        </p>
                                                                        <p className="truncate font-mono text-[10px] text-neutral-500">
                                                                            {rel.target_qualified_name}
                                                                        </p>
                                                                        {rel.target_file && (
                                                                            <p className="truncate text-[10px] text-neutral-500">
                                                                                {rel.target_file}
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                )
                                                            }
                                                        )}
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </ScrollArea>
                            </aside>
                        )}
                    </div>
                </main>
            </div>
        </div>
    )
}

function generatePageNumbers(current: number, total: number): (number | null)[] {
    if (total <= 7) {
        return Array.from({ length: total }, (_, i) => i + 1)
    }

    const pages: (number | null)[] = [1]

    if (current > 3) {
        pages.push(null)
    }

    const start = Math.max(2, current - 1)
    const end = Math.min(total - 1, current + 1)

    for (let i = start; i <= end; i++) {
        pages.push(i)
    }

    if (current < total - 2) {
        pages.push(null)
    }

    pages.push(total)

    return pages
}
