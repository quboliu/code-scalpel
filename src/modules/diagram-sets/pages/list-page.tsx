'use client'

/**
 * /diagram-sets — 我的图 + 图范式 双视图页
 *
 * Tab「图」：现有「我的图」scope=mine 列表（Phase B 已上线，不破坏）
 *           包含：DiagramDetailDrawer + 发布/fork 抽屉
 *           + Phase C1 只读汇聚（codeset Space 图文件）
 * Tab「图范式」：DiagramParadigmWorkspace（图范式管理 + 蒸馏工作台）
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { GitFork, Layers, Plus, RefreshCcw, Search } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
    useDiagramSets,
    type DiagramSetRow,
} from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
import { DiagramDetailDrawer } from '../components/DiagramDetailDrawer'
import { useI18n, type Locale } from '@/lib/i18n'
import { api, resolveApiBase, type SpaceFileItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiagramParadigmWorkspace } from '@/components/diagram-paradigm/DiagramParadigmWorkspace'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { formatDate, cn } from '@/lib/utils'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'

type DiagramSort = 'recent' | 'created' | 'name'
const ENGINE_COLOR: Record<string, string> = {
    mermaid: '#ff3670',
    graphviz: '#2e7dd1',
    d2: '#6a5cff',
    plantuml: '#d6a32f',
    excalidraw: '#6965db',
    drawio: '#f0833a',
    markmap: '#3aab74',
}
const ENGINE_LABEL: Record<string, string> = { plantuml: 'PlantUML', drawio: 'Draw.io', d2: 'D2' }
const SOURCE_LABEL: Record<string, string> = { builtin: 'Built-in', user: 'User', ai_generated: 'AI-generated' }
const VIS_LABEL: Record<string, string> = { public: 'Public', private: 'Private' }
const TAG_NOISE = new Set(
    ['mermaid', 'graphviz', 'd2', 'plantuml', 'excalidraw', 'drawio', 'markmap', 'sample', 'basic'].map((tag) => tag.toLowerCase()),
)

export default function DiagramSetsPage() {
    const { locale } = useI18n()
    const zh = locale === 'zh'

    const [activeView, setActiveView] = useState<'diagrams' | 'paradigms'>('diagrams')
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)

    const [q, setQ] = useState('')
    const [engine, setEngine] = useState<string>('')
    const [sourceKind, setSourceKind] = useState<string>('')
    const [selectedTags, setSelectedTags] = useState<string[]>([])
    const [visibility, setVisibility] = useState<string>('')
    const [detailId, setDetailId] = useState<string | null>(null)
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [sort, setSort] = useState<DiagramSort>('recent')

    const { items, total, loading, error, refetch } = useDiagramSets({
        q: q.trim() || undefined,
        engine: engine || undefined,
        sourceKind: (sourceKind as 'builtin' | 'user' | 'ai_generated' | undefined) || undefined,
        tags: selectedTags.length ? selectedTags : undefined,
        scope: undefined,
        pageSize: 200,
    })

    const tagFacets = useMemo(() => {
        const counts = new Map<string, number>()
        for (const diagram of items) {
            for (const tag of diagram.tags) {
                if (!tag.tag || TAG_NOISE.has(tag.tag.toLowerCase())) continue
                counts.set(tag.tag, (counts.get(tag.tag) ?? 0) + 1)
            }
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([value, count]) => ({ value, count }))
    }, [items])

    const sourceCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const diagram of items) {
            counts.set(diagram.source_kind, (counts.get(diagram.source_kind) ?? 0) + 1)
        }
        return counts
    }, [items])

    const engineCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const diagram of items) {
            if (diagram.engine) counts.set(diagram.engine, (counts.get(diagram.engine) ?? 0) + 1)
        }
        return counts
    }, [items])
    const visibilityCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const diagram of items) {
            if (diagram.visibility) counts.set(diagram.visibility, (counts.get(diagram.visibility) ?? 0) + 1)
        }
        return counts
    }, [items])

    const detail: DiagramSetRow | null = detailId
        ? items.find((diagram) => diagram.id === detailId) ?? null
        : null

    const sortedItems = useMemo(() => {
        const base = visibility ? items.filter((item) => item.visibility === visibility) : items
        return [...base].sort((a, b) => {
            if (sort === 'name') return a.name.localeCompare(b.name, zh ? 'zh' : 'en')
            if (sort === 'created') return (b.created_at || '').localeCompare(a.created_at || '')
            return (b.updated_at || '').localeCompare(a.updated_at || '')
        })
    }, [items, sort, visibility, zh])

    const router = useRouter()
    const spaceDiagramQuery = useQuery({
        queryKey: ['space-my-files-diagrams'],
        queryFn: () => api.space.listMyFiles({ kinds: 'graphviz,drawio,excalidraw,d2,svg', page_size: 50 }),
    })
    const spaceDiagramFiles: SpaceFileItem[] = spaceDiagramQuery.data?.items || []

    const toggleTag = (tag: string) => {
        setSelectedTags((prev) =>
            prev.includes(tag) ? prev.filter((value) => value !== tag) : [...prev, tag],
        )
    }

    const clearAllFilters = () => {
        setQ('')
        setEngine('')
        setSourceKind('')
        setVisibility('')
        setSelectedTags([])
    }

    const sourceKindLabel = (value: string) => SOURCE_LABEL[value] || value

    const selectedFilterCount = (engine ? 1 : 0) + (sourceKind ? 1 : 0) + (visibility ? 1 : 0) + selectedTags.length
    const activeFilterCount = selectedFilterCount + (q.trim() ? 1 : 0)

    const sortOptions: { value: DiagramSort; label: string }[] = [
        { value: 'recent', label: zh ? '最近更新' : 'Recently updated' },
        { value: 'created', label: zh ? '最新创建' : 'Newest' },
        { value: 'name', label: zh ? '名称 A-Z' : 'Name A–Z' },
    ]

    const filterSections: FilterRailSection[] = [
        {
            id: 'engine',
            title: zh ? '引擎' : 'Engine',
            defaultOpen: true,
            items: Array.from(engineCounts.entries())
                .sort((a, b) => b[1] - a[1] || engineLabel(a[0]).localeCompare(engineLabel(b[0])))
                .map(([value, count]) => ({
                    id: value,
                    label: engineLabel(value),
                    selected: engine === value,
                    onToggle: () => setEngine((current) => (current === value ? '' : value)),
                    count,
                    color: engineDot(value),
                })),
        },
        {
            id: 'source',
            title: zh ? '来源' : 'Source',
            defaultOpen: true,
            items: Array.from(sourceCounts.entries())
                .sort((a, b) => b[1] - a[1] || sourceKindLabel(a[0]).localeCompare(sourceKindLabel(b[0])))
                .map(([value, count]) => ({
                    id: value,
                    label: sourceKindLabel(value),
                    selected: sourceKind === value,
                    onToggle: () => setSourceKind((current) => (current === value ? '' : value)),
                    count,
                })),
        },
        ...(tagFacets.length > 0
            ? [
                  {
                      id: 'tags',
                      title: zh ? '标签' : 'Tags',
                      searchable: true,
                      defaultOpen: true,
                      items: tagFacets.slice(0, 20).map((facet) => ({
                          id: facet.value,
                          label: facet.value,
                          selected: selectedTags.includes(facet.value),
                          onToggle: () => toggleTag(facet.value),
                          count: facet.count,
                      })),
                  },
              ]
            : []),
        ...(visibilityCounts.size > 0
            ? [
                  {
                      id: 'visibility',
                      title: 'Visibility',
                      defaultOpen: false,
                      items: Array.from(visibilityCounts.entries())
                          .sort((a, b) => b[1] - a[1] || (VIS_LABEL[a[0]] || a[0]).localeCompare(VIS_LABEL[b[0]] || b[0]))
                          .map(([value, count]) => ({
                              id: value,
                              label: VIS_LABEL[value] || value,
                              selected: visibility === value,
                              onToggle: () => setVisibility((current) => (current === value ? '' : value)),
                              count,
                          })),
                  },
              ]
            : []),
    ]

    const hidePageChrome = activeView === 'paradigms' && paradigmWorkbenchActive
    const countText =
        sortedItems.length === total
            ? String(total)
            : `${sortedItems.length} / ${total}`
    const headerAction = (
        <Link href="/workbench/draw">
            <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                <Plus className="h-3.5 w-3.5" />
                {zh ? '新建图' : 'New diagram'}
            </Button>
        </Link>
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
                        <div className="mb-3 flex flex-wrap items-center gap-3">
                            <div className="flex items-baseline gap-2 text-lg">
                                <h1 className="font-semibold leading-7">{zh ? '图谱集' : 'Diagram sets'}</h1>
                                <span className="text-sm font-normal text-gray-400">{countText}</span>
                            </div>
                            <div className="relative min-w-0 flex-1 sm:max-w-xs">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="search"
                                    value={q}
                                    onChange={(event) => setQ(event.target.value)}
                                    placeholder={zh ? '搜索图谱...' : 'Search diagrams...'}
                                    className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => setFiltersOpen((value) => !value)}
                                className={cn(
                                    'btn rounded-full lg:hidden',
                                    filtersOpen || activeFilterCount > 0
                                        ? 'border-gray-900 text-gray-950 dark:border-gray-100 dark:text-gray-100'
                                        : '',
                                )}
                            >
                                {zh ? '筛选' : 'Filters'}
                                {activeFilterCount > 0 && (
                                    <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>
                            <label className="flex items-center gap-1.5 text-sm text-gray-500">
                                <span className="hidden sm:inline">{zh ? '排序' : 'Sort'}</span>
                                <select
                                    value={sort}
                                    onChange={(event) => setSort(event.target.value as DiagramSort)}
                                    className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                                >
                                    {sortOptions.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <button type="button" onClick={() => setActiveView('paradigms')} className="btn rounded-full">
                                <GitFork className="h-3.5 w-3.5" />
                                {zh ? '图范式' : 'Paradigms'}
                            </button>
                            {headerAction}
                        </div>

                        {filtersOpen && (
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

                        {selectedFilterCount > 0 && (
                            <div className="mb-3 flex flex-wrap items-center gap-1.5">
                                {engine && (
                                    <FilterChip onRemove={() => setEngine('')}>
                                        <span className="text-gray-400">{zh ? '引擎' : 'Engine'}:</span>
                                        {engine}
                                    </FilterChip>
                                )}
                                {sourceKind && (
                                    <FilterChip onRemove={() => setSourceKind('')}>
                                        <span className="text-gray-400">{zh ? '来源' : 'Source'}:</span>
                                {sourceKindLabel(sourceKind)}
                            </FilterChip>
                        )}
                        {visibility && (
                            <FilterChip onRemove={() => setVisibility('')}>
                                <span className="text-gray-400">Visibility:</span>
                                {VIS_LABEL[visibility] || visibility}
                            </FilterChip>
                        )}
                        {selectedTags.map((tag) => (
                                    <FilterChip key={tag} onRemove={() => toggleTag(tag)}>
                                        <span className="text-gray-400">{zh ? '标签' : 'Tag'}:</span>
                                        {tag}
                                    </FilterChip>
                                ))}
                                <button onClick={clearAllFilters} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                                    {zh ? '清除全部' : 'Clear all'}
                                </button>
                            </div>
                        )}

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
                                        '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
                                    )
                                    await reindexDiagramSet(diagram.id).catch(() => {})
                                    setTimeout(refetch, 1500)
                                }}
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
        </Tabs>
    )
}

function FilterChip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
    return (
        <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300"
        >
            {children}
            <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
                <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
        </button>
    )
}

const RENDERABLE_ENGINES: ReadonlySet<string> = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])
const colsFor = (width: number) => (width < 520 ? 1 : width < 900 ? 2 : 3)

function engineDot(engine: string) {
    return ENGINE_COLOR[(engine || '').toLowerCase()] || '#9ca3af'
}

function engineLabel(engine: string) {
    const normalized = (engine || '').toLowerCase()
    if (!normalized) return 'diagram'
    return ENGINE_LABEL[normalized] || normalized.charAt(0).toUpperCase() + normalized.slice(1)
}

function sourceLabel(sourceKind: DiagramSetRow['source_kind']) {
    return SOURCE_LABEL[sourceKind] || 'User'
}

function tagColorForDiagram(tag: string) {
    let hash = 0
    for (let index = 0; index < tag.length; index += 1) hash = (hash * 31 + tag.charCodeAt(index)) % 360
    return { bg: `hsl(${hash} 85% 95%)`, fg: `hsl(${hash} 70% 28%)` }
}

function DiagramSkeletonMasonry({ count = 9 }: { count?: number }) {
    const items = Array.from({ length: count }, (_, index) => ({
        id: `skel-${index}`,
        height: 140 + ((index * 53) % 180),
    }))
    return (
        <div className="flex items-start gap-4">
            {[0, 1, 2].map((column) => (
                <div key={column} className="flex min-w-0 flex-1 flex-col gap-4">
                    {items.filter((_, index) => index % 3 === column).map((item) => (
                        <div key={item.id} className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900" style={{ height: item.height }}>
                            <div className="h-full w-full animate-pulse bg-gray-100 dark:bg-gray-900" />
                        </div>
                    ))}
                </div>
            ))}
        </div>
    )
}

function DiagramMasonry({
    items,
    onOpen,
    onReindex,
}: {
    items: DiagramSetRow[]
    onOpen: (diagram: DiagramSetRow) => void
    onReindex: (diagram: DiagramSetRow) => void
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [cols, setCols] = useState(3)

    useEffect(() => {
        const el = ref.current
        if (!el) return
        const measure = () => {
            const width = el.clientWidth
            if (width) setCols(colsFor(width))
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const columns: DiagramSetRow[][] = Array.from({ length: cols }, () => [])
    items.forEach((diagram, index) => columns[index % cols].push(diagram))

    return (
        <div ref={ref} className="flex items-start gap-4">
            {columns.map((column, index) => (
                <div key={index} className="flex min-w-0 flex-1 flex-col gap-4">
                    {column.map((diagram) => (
                        <DiagramTile
                            key={diagram.id}
                            diagram={diagram}
                            onOpen={() => onOpen(diagram)}
                            onReindex={() => onReindex(diagram)}
                        />
                    ))}
                </div>
            ))}
        </div>
    )
}

function DiagramTile({ diagram, onOpen, onReindex }: { diagram: DiagramSetRow; onOpen: () => void; onReindex: () => void }) {
    const thumbnail = diagramThumbUrl(diagram)
    const renderable = RENDERABLE_ENGINES.has((diagram.engine || '').toLowerCase())
    const [mode, setMode] = useState<'img' | 'render' | 'placeholder'>(thumbnail ? 'img' : renderable ? 'render' : 'placeholder')
    const [thumbnailSrc, setThumbnailSrc] = useState<string | null>(null)
    const visual = mode === 'img' || mode === 'render'

    useEffect(() => {
        if (!thumbnail) {
            setThumbnailSrc(null)
            setMode(renderable ? 'render' : 'placeholder')
            return
        }

        let active = true
        let objectUrl: string | null = null
        setMode('img')
        setThumbnailSrc(null)

        const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
        fetch(thumbnail, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
            .then((response) => {
                if (!response.ok) throw new Error(`thumbnail ${response.status}`)
                return response.blob()
            })
            .then((blob) => {
                if (!active) return
                objectUrl = URL.createObjectURL(blob)
                setThumbnailSrc(objectUrl)
            })
            .catch(() => {
                if (active) setMode(renderable ? 'render' : 'placeholder')
            })

        return () => {
            active = false
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
    }, [renderable, thumbnail])

    return (
        <button
            type="button"
            onClick={onOpen}
            className="group block w-full overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
        >
            <div className="relative max-h-[460px] overflow-hidden">
                {mode === 'img' && thumbnailSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbnailSrc} alt={diagram.name} loading="lazy" onError={() => setMode(renderable ? 'render' : 'placeholder')} className="block w-full bg-white" />
                ) : null}
                {mode === 'render' ? (
                    <GraphRenderer
                        engine={diagram.engine as GraphEngine}
                        source={diagram.source}
                        interactionMode="static"
                        errorMode="summary"
                        className="cdg block w-full rounded-none border-0 bg-white p-1.5"
                    />
                ) : null}
                {mode === 'placeholder' ? <DiagramPlaceholder diagram={diagram} /> : null}

                {visual ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent transition-opacity group-hover:opacity-0 dark:from-gray-900" /> : null}
                <button
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation()
                        onReindex()
                    }}
                    className="absolute right-2 top-2 z-10 rounded-md bg-white/85 p-1.5 text-gray-400 opacity-0 shadow-sm backdrop-blur transition hover:bg-white hover:text-gray-900 group-hover:opacity-100 dark:bg-gray-950/80 dark:hover:bg-gray-900 dark:hover:text-gray-100"
                    aria-label="Re-index"
                    title="Re-index"
                >
                    <RefreshCcw className="h-3.5 w-3.5" />
                </button>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-3 pb-2 pt-8 opacity-0 transition-opacity group-hover:opacity-100">
                    <div className="truncate text-[13px] font-medium text-white">{diagram.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/80">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: engineDot(diagram.engine) }} />
                        {engineLabel(diagram.engine)}
                        <span className="text-white/40">·</span>
                        {sourceLabel(diagram.source_kind)}
                    </div>
                </div>
            </div>
        </button>
    )
}

function diagramThumbUrl(diagram: DiagramSetRow): string | null {
    const thumbnailStatus = (diagram as DiagramSetRow & { thumbnail_status?: string }).thumbnail_status
    if (!diagram.thumbnail || thumbnailStatus === 'failed') return null
    if (/^https?:\/\//.test(diagram.thumbnail)) return diagram.thumbnail
    const normalizedPath = diagram.thumbnail.startsWith('/') ? diagram.thumbnail : `/${diagram.thumbnail}`
    return `${resolveApiBase()}${normalizedPath}`
}

function DiagramPlaceholder({ diagram }: { diagram: DiagramSetRow }) {
    const tags = diagram.tags.map((tag) => tag.tag).filter((tag) => !TAG_NOISE.has(tag.toLowerCase())).slice(0, 4)
    return (
        <div className="flex min-h-[150px] flex-col gap-2 bg-gradient-to-b from-gray-50 to-white p-4 dark:from-gray-900 dark:to-gray-950">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: engineDot(diagram.engine) }} />
                {engineLabel(diagram.engine)}
            </div>
            <div className="line-clamp-3 text-[15px] font-semibold text-gray-800 dark:text-gray-100">{diagram.name}</div>
            {diagram.description ? <p className="line-clamp-2 text-xs text-gray-500">{diagram.description}</p> : null}
            {tags.length > 0 ? (
                <div className="mt-auto flex flex-wrap gap-1">
                    {tags.map((tag) => {
                        const color = tagColorForDiagram(tag)
                        return (
                            <span key={tag} className="rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: color.bg, color: color.fg }}>
                                {tag}
                            </span>
                        )
                    })}
                </div>
            ) : null}
        </div>
    )
}

function SpaceDiagramSection({
    files,
    isLoading,
    locale,
    onOpen,
}: {
    files: SpaceFileItem[]
    isLoading: boolean
    locale: Locale
    onOpen: (file: SpaceFileItem) => void
}) {
    const zh = locale === 'zh'
    if (isLoading) {
        return (
            <section className="mt-6 space-y-3">
                <SectionTitle title={zh ? '来自我的 codeset' : 'From my codesets'} count={undefined} />
                <DiagramSkeletonMasonry count={3} />
            </section>
        )
    }
    if (files.length === 0) return null

    return (
        <section className="mt-6 space-y-3">
            <SectionTitle title={zh ? '来自我的 codeset' : 'From my codesets'} count={files.length} />
            <div className="flex items-start gap-4">
                {files.map((file) => (
                    <SpaceDiagramTile key={file.id} file={file} locale={locale} onOpen={() => onOpen(file)} />
                ))}
            </div>
        </section>
    )
}

function SpaceDiagramTile({ file, locale, onOpen }: { file: SpaceFileItem; locale: Locale; onOpen: () => void }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="group block min-w-0 flex-1 overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
        >
            <div className="relative flex min-h-[150px] flex-col gap-2 bg-gradient-to-b from-gray-50 to-white p-4 dark:from-gray-900 dark:to-gray-950">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: engineDot(file.file_kind) }} />
                    {engineLabel(file.file_kind)}
                </div>
                <div className="line-clamp-3 text-[15px] font-semibold text-gray-800 dark:text-gray-100">{file.name}</div>
                <p className="line-clamp-2 text-xs text-gray-500">{file.project_name}</p>
                <p className="mt-auto truncate font-mono text-[11px] text-gray-400">{file.path}</p>
                <div className="mt-1 text-[11px] text-gray-400">{formatDate(file.updated_at, locale)}</div>
            </div>
        </button>
    )
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
    return (
        <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
            {count !== undefined && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">{count}</span>
            )}
        </div>
    )
}

function EmptyMine({ locale, hasSpaceFiles }: { locale: Locale; hasSpaceFiles: boolean }) {
    const zh = locale === 'zh'
    return (
        <div className="rounded-xl border border-dashed border-gray-200 p-10 text-center dark:border-gray-700">
            <p className="text-sm text-gray-500">{zh ? '你还没有自己的图。' : 'You have no diagrams yet.'}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-gray-400">
                {hasSpaceFiles
                    ? zh
                        ? '本页只显示你的图；下方仍会列出来自 codeset 的图文件。'
                        : 'This page shows your own diagrams; diagram files from codesets are still listed below.'
                    : zh
                      ? '平台预置示例图库已移到 Market，可以去 Market 浏览并一键 Fork，或直接新建一张图。'
                      : 'Platform sample diagrams live in the Market. Browse and fork from there, or create a new diagram.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Link href="/market?type=diagram">
                    <Button size="sm" variant="outline" className="rounded-full px-3.5">
                        {zh ? '去 Market 浏览' : 'Browse Market'}
                    </Button>
                </Link>
                <Link href="/workbench/draw">
                    <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                        <Plus className="h-3.5 w-3.5" />
                        {zh ? '新建图' : 'New diagram'}
                    </Button>
                </Link>
            </div>
        </div>
    )
}
