'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Boxes, ExternalLink, GitBranch, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type CatalogEntity, type EntityRelation } from '@/lib/api'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 24

const typeColors: Record<string, string> = {
    Function: '#16a34a',
    Method: '#0f766e',
    Package: '#7c3aed',
    Struct: '#0284c7',
    Interface: '#4f46e5',
    Variable: '#be123c',
    Constant: '#dc2626',
    TypeAlias: '#2563eb',
    Field: '#64748b',
    File: '#64748b',
}

function fileHref(projectId: string, entity: Pick<CatalogEntity, 'file' | 'start_line'>) {
    if (!entity.file) return `/codesets/${projectId}/files`
    return `/codesets/${projectId}/files?path=${encodeURIComponent(entity.file)}${entity.start_line ? `&line=${entity.start_line}` : ''}`
}

function EntityRow({
    projectId,
    entity,
    active,
    onSelect,
}: {
    projectId: string
    entity: CatalogEntity
    active: boolean
    onSelect: () => void
}) {
    return (
        <div
            className={cn(
                'border-b border-gray-100 px-3 py-3 transition-colors',
                active ? 'bg-gray-950 text-white' : 'bg-white hover:bg-gray-50',
            )}
        >
            <button type="button" onClick={onSelect} className="flex w-full items-start gap-3 text-left">
                <GitBranch className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-white/70' : 'text-gray-400')} />
                <span className="min-w-0 flex-1">
                    <span className={cn('block truncate text-sm font-semibold', active ? 'text-white' : 'text-gray-950')}>{entity.name}</span>
                    <span className={cn('mt-1 block truncate text-xs', active ? 'text-white/65' : 'text-gray-500')}>
                        {entity.qualified_name || entity.file || entity.element_id}
                    </span>
                </span>
            </button>
            {entity.file ? (
                <Link
                    href={fileHref(projectId, entity)}
                    className={cn(
                        'ml-7 mt-2 inline-flex max-w-[calc(100%-1.75rem)] items-center gap-1 rounded-md border px-2 py-1 text-[11px]',
                        active
                            ? 'border-white/15 bg-white/10 text-white/80 hover:bg-white/15'
                            : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-950',
                    )}
                >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                        {entity.file}
                        {entity.start_line ? `:${entity.start_line}` : ''}
                    </span>
                </Link>
            ) : null}
        </div>
    )
}

function RelationsPanel({
    projectId,
    selectedEntity,
}: {
    projectId: string
    selectedEntity: CatalogEntity | null
}) {
    const relationsQuery = useQuery({
        queryKey: ['visual-graph-entity-relations', projectId, selectedEntity?.element_id],
        queryFn: () => api.graph.entityRelations(projectId, selectedEntity!.element_id),
        enabled: !!selectedEntity,
    })

    const relations = relationsQuery.data?.relations || []

    return (
        <aside className="hidden min-h-0 w-[320px] shrink-0 flex-col border-l border-gray-200 bg-gray-50/80 xl:flex">
            <div className="border-b border-gray-200 bg-white px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Relations</p>
                <h3 className="mt-1 truncate text-sm font-semibold text-gray-950">
                    {selectedEntity?.name || 'Select an entity'}
                </h3>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {!selectedEntity ? (
                    <div className="rounded-lg border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-xs leading-5 text-gray-500">
                        选择一个实体查看入边、出边和源码位置。
                    </div>
                ) : relationsQuery.isLoading ? (
                    <div className="space-y-2">
                        {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-14 rounded-lg" />)}
                    </div>
                ) : relationsQuery.error ? (
                    <div className="rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-700">
                        {relationsQuery.error instanceof Error ? relationsQuery.error.message : 'Relations load failed'}
                    </div>
                ) : relations.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-xs text-gray-500">
                        暂无关系数据。
                    </div>
                ) : (
                    <div className="space-y-2">
                        {relations.map((relation) => (
                            <RelationCard key={`${relation.relation_type}-${relation.target_element_id}-${relation.direction}`} projectId={projectId} relation={relation} />
                        ))}
                    </div>
                )}
            </div>
        </aside>
    )
}

function RelationCard({ projectId, relation }: { projectId: string; relation: EntityRelation }) {
    const href = relation.target_file ? `/codesets/${projectId}/files?path=${encodeURIComponent(relation.target_file)}` : `/codesets/${projectId}/files`
    return (
        <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">{relation.relation_type}</span>
                <span className="text-[10px] text-gray-400">{relation.direction}</span>
            </div>
            <p className="mt-2 truncate text-sm font-semibold text-gray-950">{relation.target_name}</p>
            <p className="mt-1 truncate text-xs text-gray-500">{relation.target_qualified_name || relation.target_type}</p>
            {relation.target_file ? (
                <Link href={href} className="mt-2 inline-flex max-w-full items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-100 hover:text-gray-950">
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">{relation.target_file}</span>
                </Link>
            ) : null}
        </div>
    )
}

export function GraphEntityView({
    projectId,
    viewSwitch,
}: {
    projectId: string
    viewSwitch?: ReactNode
}) {
    const [selectedType, setSelectedType] = useState('')
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [selectedEntity, setSelectedEntity] = useState<CatalogEntity | null>(null)

    const summaryQuery = useQuery({
        queryKey: ['visual-graph-summary', projectId],
        queryFn: () => api.graph.catalogSummary(projectId),
    })

    const activeType = selectedType || summaryQuery.data?.counts[0]?.type || ''

    const entitiesQuery = useQuery({
        queryKey: ['visual-graph-entities', projectId, activeType, page, search],
        queryFn: () => api.graph.catalogEntities(projectId, {
            type: activeType,
            page,
            page_size: PAGE_SIZE,
            search: search.trim() || undefined,
        }),
        enabled: !!activeType,
    })

    const totalPages = Math.max(1, Math.ceil((entitiesQuery.data?.total || 0) / PAGE_SIZE))
    const counts = summaryQuery.data?.counts || []
    const entities = useMemo(() => entitiesQuery.data?.items || [], [entitiesQuery.data?.items])

    useEffect(() => {
        setSelectedEntity(null)
        setPage(1)
    }, [activeType, search])

    useEffect(() => {
        if (entities.length === 0) {
            setSelectedEntity(null)
            return
        }
        if (!selectedEntity || !entities.some((entity) => entity.element_id === selectedEntity.element_id)) {
            setSelectedEntity(entities[0])
        }
    }, [entities, selectedEntity])

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
            <div className="flex min-h-[56px] items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <Boxes className="h-4 w-4 text-gray-700" />
                        <h1 className="truncate text-sm font-semibold text-gray-950">Graph</h1>
                        {summaryQuery.data ? (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                                {summaryQuery.data.total.toLocaleString()} entities
                            </span>
                        ) : null}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">按实体、类型和关系检查项目图谱。</p>
                </div>
                {viewSwitch}
            </div>

            {summaryQuery.error ? (
                <div className="flex flex-1 items-center justify-center p-6">
                    <div className="max-w-md rounded-lg border border-red-100 bg-red-50 p-4 text-sm text-red-700">
                        <AlertTriangle className="mb-2 h-5 w-5" />
                        {summaryQuery.error instanceof Error ? summaryQuery.error.message : 'Graph summary load failed'}
                    </div>
                </div>
            ) : (
                <div className="grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)] overflow-hidden lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_320px]">
                    <aside className="min-h-0 overflow-y-auto border-r border-gray-200 bg-gray-50/80 p-3">
                        {summaryQuery.isLoading ? (
                            <div className="space-y-2">
                                {Array.from({ length: 10 }).map((_, index) => <Skeleton key={index} className="h-9 rounded-lg" />)}
                            </div>
                        ) : counts.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-gray-200 bg-white px-3 py-8 text-center text-xs text-gray-500">
                                暂无图谱实体。
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                {counts.map((item) => {
                                    const active = activeType === item.type
                                    return (
                                        <button
                                            key={item.type}
                                            type="button"
                                            onClick={() => setSelectedType(item.type)}
                                            className={cn(
                                                'flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs transition-colors',
                                                active ? 'bg-gray-950 text-white shadow-sm' : 'bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-950',
                                            )}
                                        >
                                            <span className="flex min-w-0 items-center gap-2">
                                                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: typeColors[item.type] || '#94a3b8' }} />
                                                <span className="truncate">{item.type}</span>
                                            </span>
                                            <span className={cn('font-mono text-[11px]', active ? 'text-white/70' : 'text-gray-400')}>
                                                {item.count.toLocaleString()}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </aside>

                    <section className="min-h-0 min-w-0 overflow-hidden bg-white">
                        <div className="flex h-12 items-center gap-2 border-b border-gray-200 px-3">
                            <div className="relative min-w-0 flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                <Input
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    className="h-8 rounded-lg border-gray-200 bg-gray-50 pl-9 text-xs"
                                    placeholder={`Search ${activeType || 'entities'}`}
                                />
                            </div>
                            <span className="hidden text-xs text-gray-500 md:inline">
                                {(entitiesQuery.data?.total || 0).toLocaleString()} results
                            </span>
                        </div>

                        <div className="min-h-0 h-[calc(100%-48px)] overflow-y-auto">
                            {entitiesQuery.isLoading ? (
                                <div className="space-y-0">
                                    {Array.from({ length: 12 }).map((_, index) => (
                                        <div key={index} className="border-b border-gray-100 px-3 py-3">
                                            <Skeleton className="h-11 rounded-lg" />
                                        </div>
                                    ))}
                                </div>
                            ) : entitiesQuery.error ? (
                                <div className="m-4 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700">
                                    {entitiesQuery.error instanceof Error ? entitiesQuery.error.message : 'Entities load failed'}
                                </div>
                            ) : entities.length === 0 ? (
                                <div className="m-4 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-500">
                                    没有匹配的实体。
                                </div>
                            ) : (
                                <>
                                    {entities.map((entity) => (
                                        <EntityRow
                                            key={entity.element_id}
                                            projectId={projectId}
                                            entity={entity}
                                            active={selectedEntity?.element_id === entity.element_id}
                                            onSelect={() => setSelectedEntity(entity)}
                                        />
                                    ))}
                                    <div className="flex items-center justify-between gap-3 px-3 py-3 text-xs text-gray-500">
                                        <span>Page {page} / {totalPages}</span>
                                        <div className="flex items-center gap-2">
                                            <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                                                Prev
                                            </Button>
                                            <Button type="button" size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>
                                                Next
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </section>

                    <RelationsPanel projectId={projectId} selectedEntity={selectedEntity} />
                </div>
            )}
        </div>
    )
}
