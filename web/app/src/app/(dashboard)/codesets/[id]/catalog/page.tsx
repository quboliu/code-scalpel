'use client'

import { useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { api, type CatalogEntity, type EntityRelation } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useI18n } from '@/lib/i18n'
import { GraphModuleNav } from '@/components/graph-module-nav'

const TYPE_COLORS: Record<string, string> = {
    Function: '#22c55e', Method: '#16a34a', Package: '#7c3aed',
    Struct: '#0891b2', Interface: '#8b5cf6', Variable: '#d97706',
    Constant: '#ea580c', TypeAlias: '#6366f1', Field: '#f59e0b', File: '#64748b',
}

const PAGE_SIZE = 20

export default function GraphDbCatalogPage() {
    const { t } = useI18n()
    const params = useParams()
    const codesetId = params.id as string

    const [selectedType, setSelectedType] = useState<string>('')
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [searchInput, setSearchInput] = useState('')
    const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null)

    // Fetch catalog summary (type counts)
    const {
        data: summary,
        isLoading: summaryLoading,
        error: summaryError,
    } = useQuery({
        queryKey: ['catalog-summary', codesetId],
        queryFn: () => api.graph.catalogSummary(codesetId),
    })

    // Auto-select first type when summary loads
    const activeType = selectedType || summary?.counts?.[0]?.type || ''

    // Fetch entities for the active type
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

    // Fetch relations for selected entity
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
        (e: React.KeyboardEvent) => {
            if (e.key === 'Enter') handleSearch()
        },
        [handleSearch]
    )

    const totalPages = entities ? Math.ceil(entities.total / PAGE_SIZE) : 0

    // --- Error state ---
    if (summaryError) {
        return (
            <div>
                <GraphModuleNav codesetId={codesetId} />
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                    Failed to load catalog summary. Please try again later.
                </div>
            </div>
        )
    }

    // --- Loading state ---
    if (summaryLoading) {
        return (
            <div>
                <GraphModuleNav codesetId={codesetId} />
                <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-4 h-[calc(100vh-12rem)]">
                    <div className="space-y-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <Skeleton key={i} className="h-9 w-full" />
                        ))}
                    </div>
                    <div className="space-y-3">
                        <Skeleton className="h-10 w-full" />
                        {Array.from({ length: 8 }).map((_, i) => (
                            <Skeleton key={i} className="h-8 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    if (!summary || summary.counts.length === 0) {
        return (
            <div>
                <GraphModuleNav codesetId={codesetId} />
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No entities found in this codebase.
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-3">
            <GraphModuleNav codesetId={codesetId} />
            <p className="text-sm text-muted-foreground">{t('graphDb.catalogDesc')}</p>
            <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-4 h-[calc(100vh-14rem)]">
                {/* --- Left sidebar: type filter --- */}
                <ScrollArea className="rounded-lg border bg-card">
                    <div className="p-2 space-y-0.5">
                        {summary.counts.map(({ type, count }) => {
                            const isActive = type === activeType
                            const color = TYPE_COLORS[type] || '#94a3b8'
                            return (
                                <button
                                    key={type}
                                    onClick={() => handleTypeSelect(type)}
                                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors ${
                                        isActive
                                            ? 'bg-primary/10 text-primary font-medium'
                                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                                    }`}
                                >
                                    <span className="flex items-center gap-2 truncate">
                                        <span
                                            className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: color }}
                                        />
                                        <span className="truncate">{type}</span>
                                    </span>
                                    <span className="ml-2 shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-mono tabular-nums">
                                        {count}
                                    </span>
                                </button>
                            )
                        })}
                        {/* total */}
                        <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground border-t mt-1 pt-2">
                            <span>Total</span>
                            <span className="font-mono tabular-nums">{summary.total}</span>
                        </div>
                    </div>
                </ScrollArea>

                {/* --- Main content area --- */}
                <div className="flex flex-col min-h-0">
                    {/* Search bar */}
                    <div className="flex gap-2 mb-3">
                        <Input
                            placeholder={`Search ${activeType}...`}
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                            className="flex-1"
                        />
                        <Button variant="outline" size="sm" onClick={handleSearch}>
                            Search
                        </Button>
                        {search && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setSearch('')
                                    setSearchInput('')
                                    setPage(1)
                                }}
                            >
                                Clear
                            </Button>
                        )}
                    </div>

                    {/* Content area with optional detail panel */}
                    <div className={`flex gap-4 flex-1 min-h-0 ${selectedEntityId ? '' : ''}`}>
                        {/* Entity table */}
                        <div className={`flex flex-col min-h-0 ${selectedEntityId ? 'flex-1' : 'w-full'}`}>
                            {entitiesError ? (
                                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                                    Failed to load entities. Please try again.
                                </div>
                            ) : entitiesLoading ? (
                                <div className="space-y-2">
                                    {Array.from({ length: 10 }).map((_, i) => (
                                        <Skeleton key={i} className="h-8 w-full" />
                                    ))}
                                </div>
                            ) : !entities || entities.items.length === 0 ? (
                                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                    {search
                                        ? `No ${activeType} entities matching "${search}".`
                                        : `No ${activeType} entities found.`}
                                </div>
                            ) : (
                                <>
                                    {/* Table header */}
                                    <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)_minmax(0,2fr)_80px] gap-2 px-3 py-2 text-xs font-medium text-muted-foreground border-b bg-muted/30 rounded-t-md">
                                        <span>Name</span>
                                        <span>Qualified Name</span>
                                        <span>File</span>
                                        <span className="text-right">Lines</span>
                                    </div>

                                    {/* Table body */}
                                    <ScrollArea className="flex-1 min-h-0">
                                        <div className="divide-y">
                                            {entities.items.map((entity: CatalogEntity) => {
                                                const isSelected = entity.element_id === selectedEntityId
                                                return (
                                                    <button
                                                        key={entity.element_id}
                                                        onClick={() =>
                                                            setSelectedEntityId(
                                                                isSelected ? null : entity.element_id
                                                            )
                                                        }
                                                        className={`grid grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)_minmax(0,2fr)_80px] gap-2 w-full px-3 py-2 text-sm text-left transition-colors ${
                                                            isSelected
                                                                ? 'bg-primary/10'
                                                                : 'hover:bg-muted/50'
                                                        }`}
                                                    >
                                                        <span className="truncate font-medium text-foreground">
                                                            {entity.name}
                                                        </span>
                                                        <span className="truncate text-muted-foreground font-mono text-xs">
                                                            {entity.qualified_name}
                                                        </span>
                                                        <span className="truncate text-muted-foreground text-xs">
                                                            {entity.file}
                                                        </span>
                                                        <span className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                                                            {entity.start_line}-{entity.end_line}
                                                        </span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </ScrollArea>

                                    {/* Pagination */}
                                    {totalPages > 1 && (
                                        <div className="flex items-center justify-between border-t px-3 py-2 mt-auto">
                                            <span className="text-xs text-muted-foreground">
                                                Page {page} of {totalPages} ({entities.total} results)
                                            </span>
                                            <div className="flex gap-1">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={page <= 1}
                                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                                >
                                                    Prev
                                                </Button>
                                                {generatePageNumbers(page, totalPages).map((p, idx) =>
                                                    p === null ? (
                                                        <span
                                                            key={`ellipsis-${idx}`}
                                                            className="px-1 text-xs text-muted-foreground self-end"
                                                        >
                                                            ...
                                                        </span>
                                                    ) : (
                                                        <Button
                                                            key={p}
                                                            variant={p === page ? 'primary' : 'outline'}
                                                            size="sm"
                                                            className="min-w-[32px]"
                                                            onClick={() => setPage(p)}
                                                        >
                                                            {p}
                                                        </Button>
                                                    )
                                                )}
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={page >= totalPages}
                                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                                >
                                                    Next
                                                </Button>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* --- Right detail panel (entity relations) --- */}
                        {selectedEntityId && (
                            <div className="w-[360px] shrink-0 rounded-lg border bg-card flex flex-col min-h-0">
                                <div className="flex items-center justify-between border-b px-4 py-3">
                                    <h3 className="text-sm font-semibold truncate">Entity Relations</h3>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 w-6 p-0 text-muted-foreground"
                                        onClick={() => setSelectedEntityId(null)}
                                    >
                                        x
                                    </Button>
                                </div>

                                <ScrollArea className="flex-1 min-h-0">
                                    <div className="p-4 space-y-4">
                                        {relationsLoading ? (
                                            <div className="space-y-3">
                                                {Array.from({ length: 4 }).map((_, i) => (
                                                    <Skeleton key={i} className="h-12 w-full" />
                                                ))}
                                            </div>
                                        ) : !relations ? (
                                            <p className="text-sm text-muted-foreground">
                                                No relation data available.
                                            </p>
                                        ) : (
                                            <>
                                                {/* Entity info */}
                                                <div className="space-y-1.5">
                                                    <p className="text-sm font-medium text-foreground">
                                                        {relations.entity.name}
                                                    </p>
                                                    <p className="font-mono text-xs text-muted-foreground break-all">
                                                        {relations.entity.qualified_name}
                                                    </p>
                                                    <div className="flex items-center gap-2">
                                                        <Badge
                                                            variant="outline"
                                                            style={{
                                                                borderColor:
                                                                    TYPE_COLORS[relations.entity.type] || '#94a3b8',
                                                                color:
                                                                    TYPE_COLORS[relations.entity.type] || '#94a3b8',
                                                            }}
                                                        >
                                                            {relations.entity.type}
                                                        </Badge>
                                                        <span className="text-xs text-muted-foreground">
                                                            {relations.entity.file}:{relations.entity.start_line}-
                                                            {relations.entity.end_line}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Relations */}
                                                {relations.relations.length === 0 ? (
                                                    <p className="text-sm text-muted-foreground">
                                                        No relations found.
                                                    </p>
                                                ) : (
                                                    <div className="space-y-2">
                                                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                                                            Relations ({relations.relations.length})
                                                        </p>
                                                        {relations.relations.map(
                                                            (rel: EntityRelation, idx: number) => {
                                                                const targetColor =
                                                                    TYPE_COLORS[rel.target_type] || '#94a3b8'
                                                                return (
                                                                    <div
                                                                        key={idx}
                                                                        className="rounded-md border p-2.5 space-y-1 text-xs"
                                                                    >
                                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                                            <span
                                                                                className={`font-medium ${
                                                                                    rel.direction === 'outgoing'
                                                                                        ? 'text-blue-500'
                                                                                        : 'text-amber-500'
                                                                                }`}
                                                                            >
                                                                                {rel.direction === 'outgoing'
                                                                                    ? '->'
                                                                                    : '<-'}
                                                                            </span>
                                                                            <Badge
                                                                                variant="secondary"
                                                                                className="text-[10px] px-1.5 py-0"
                                                                            >
                                                                                {rel.relation_type}
                                                                            </Badge>
                                                                            <Badge
                                                                                variant="outline"
                                                                                className="text-[10px] px-1.5 py-0"
                                                                                style={{
                                                                                    borderColor: targetColor,
                                                                                    color: targetColor,
                                                                                }}
                                                                            >
                                                                                {rel.target_type}
                                                                            </Badge>
                                                                        </div>
                                                                        <p className="font-medium text-foreground truncate">
                                                                            {rel.target_name}
                                                                        </p>
                                                                        <p className="text-muted-foreground truncate font-mono text-[10px]">
                                                                            {rel.target_qualified_name}
                                                                        </p>
                                                                        {rel.target_file && (
                                                                            <p className="text-muted-foreground truncate text-[10px]">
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
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

/**
 * Generate a compact set of page numbers with ellipsis for large page counts.
 * Returns an array of page numbers and nulls (representing ellipsis).
 */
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
