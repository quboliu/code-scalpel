'use client'

/**
 * /diagram-sets — 我的图 + 图范式 双视图页
 *
 * Tab「图」：现有「我的图」scope=mine 列表（Phase B 已上线，不破坏）
 *           包含：DiagramDetailDrawer + 发布/fork 抽屉
 *           + Phase C1 只读汇聚（codeset Space 图文件）
 * Tab「图范式」：DiagramParadigmWorkspace（图范式管理 + 蒸馏工作台）
 */

import { useMemo, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { GitFork, Layers, Pencil, Plus, RefreshCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
    useDiagramSets,
    type DiagramSetRow,
} from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
import { DiagramDetailDrawer } from './_components/DiagramDetailDrawer'
import { useI18n, type Locale } from '@/lib/i18n'
import { api, type SpaceFileItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiagramParadigmWorkspace } from '@/components/diagram-paradigm/DiagramParadigmWorkspace'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { formatDate, cn } from '@/lib/utils'

const ENGINE_OPTIONS = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio'] as const
const SOURCE_KIND_OPTIONS = ['builtin', 'user', 'ai_generated'] as const

export default function DiagramSetsPage() {
    const { locale } = useI18n()
    const zh = locale === 'zh'

    const searchParams = useSearchParams()
    const legacyId = searchParams.get('from') === 'legacy' ? searchParams.get('legacy_id') : null
    const [legacyDismissed, setLegacyDismissed] = useState(false)

    const [activeView, setActiveView] = useState<'diagrams' | 'paradigms'>('diagrams')
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)

    const [q, setQ] = useState('')
    const [engine, setEngine] = useState<string>('')
    const [sourceKind, setSourceKind] = useState<string>('')
    const [selectedTags, setSelectedTags] = useState<string[]>([])
    const [detailId, setDetailId] = useState<string | null>(null)
    const [filtersOpen, setFiltersOpen] = useState(false)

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
            for (const tag of diagram.tags) counts.set(tag.tag, (counts.get(tag.tag) ?? 0) + 1)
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

    const detail: DiagramSetRow | null = detailId
        ? items.find((diagram) => diagram.id === detailId) ?? null
        : null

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
        setEngine('')
        setSourceKind('')
        setSelectedTags([])
    }

    const sourceKindLabel = (value: string) => {
        if (value === 'builtin') return zh ? '内置' : 'Built-in'
        if (value === 'ai_generated') return zh ? 'AI 生成' : 'AI generated'
        if (value === 'user') return zh ? '用户' : 'User'
        return zh ? '全部来源' : 'All sources'
    }

    const activeFilterCount = (engine ? 1 : 0) + (sourceKind ? 1 : 0) + selectedTags.length

    const filterSections: FilterRailSection[] = [
        {
            id: 'engine',
            title: zh ? '引擎' : 'Engine',
            items: [
                {
                    id: 'all',
                    label: zh ? '全部引擎' : 'All engines',
                    selected: engine === '',
                    onToggle: () => setEngine(''),
                    count: total,
                },
                ...ENGINE_OPTIONS.map((value) => ({
                    id: value,
                    label: value,
                    selected: engine === value,
                    onToggle: () => setEngine((current) => (current === value ? '' : value)),
                    count: engineCounts.get(value) ?? 0,
                })),
            ],
        },
        {
            id: 'source',
            title: zh ? '来源' : 'Source',
            items: [
                {
                    id: 'all',
                    label: zh ? '全部来源' : 'All sources',
                    selected: sourceKind === '',
                    onToggle: () => setSourceKind(''),
                    count: total,
                },
                ...SOURCE_KIND_OPTIONS.map((value) => ({
                    id: value,
                    label: sourceKindLabel(value),
                    selected: sourceKind === value,
                    onToggle: () => setSourceKind((current) => (current === value ? '' : value)),
                    count: sourceCounts.get(value) ?? 0,
                })),
            ],
        },
        ...(tagFacets.length > 0
            ? [
                  {
                      id: 'tags',
                      title: zh ? '标签' : 'Tags',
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
    ]

    const hidePageChrome = activeView === 'paradigms' && paradigmWorkbenchActive
    const countLabel =
        activeView === 'diagrams'
            ? `${total} ${zh ? '张图' : total === 1 ? 'diagram' : 'diagrams'}`
            : undefined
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
            className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-white text-foreground"
        >
            {!hidePageChrome && (
                <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
                    <div className="space-y-4">
                        <PageHeader
                            title={zh ? '我的图与图范式' : 'My Diagrams & Paradigms'}
                            count={countLabel}
                            description={zh ? '统一浏览我的图与图范式' : 'Browse your diagrams and diagram paradigms in one place'}
                            action={activeView === 'diagrams' ? headerAction : undefined}
                        />

                        <div className="flex flex-wrap items-center gap-3 border-b border-black/[0.06] pb-3">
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

                        {legacyId && !legacyDismissed && activeView === 'diagrams' && (
                            <div className="flex items-center gap-2 rounded-xl border border-black/[0.07] bg-neutral-50 px-4 py-2 text-xs text-neutral-600">
                                <span>
                                    {zh ? '你从旧地址' : 'You arrived from the legacy URL'}{' '}
                                    <code className="rounded bg-white px-1 text-neutral-800">/graph-templates/{legacyId.slice(0, 8)}...</code>
                                    {zh
                                        ? ' 跳转过来。该 ID 属于旧 templates 体系，请在下方列表重新挑选。'
                                        : ' . That ID belongs to the legacy templates system. Pick a diagram from the list below.'}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setLegacyDismissed(true)}
                                    className="ml-auto rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
                                    aria-label={zh ? '关闭提示' : 'Dismiss notice'}
                                >
                                    <X size={12} />
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <TabsContent value="diagrams" className="mt-0 min-h-0 flex-1 overflow-y-auto py-5">
                <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
                    <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                        <FilterRail
                            title={zh ? '筛选' : 'Filters'}
                            activeCount={activeFilterCount}
                            sections={filterSections}
                            clearLabel={zh ? '清除' : 'Clear'}
                            onClear={clearAllFilters}
                            className="sticky top-4 hidden self-start lg:block"
                        />

                        <main className="min-w-0 space-y-4">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <div className="relative min-w-[180px] flex-1">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                                    <input
                                        type="search"
                                        value={q}
                                        onChange={(event) => setQ(event.target.value)}
                                        placeholder={zh ? '搜索名称 / 描述...' : 'Search name / description...'}
                                        className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setFiltersOpen((value) => !value)}
                                    className={cn(
                                        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                                        filtersOpen || activeFilterCount > 0
                                            ? 'border-neutral-900 text-neutral-950'
                                            : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                                    )}
                                >
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                    {zh ? '筛选' : 'Filters'}
                                    {activeFilterCount > 0 && (
                                        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                                            {activeFilterCount}
                                        </span>
                                    )}
                                </button>
                            </div>

                            {filtersOpen && (
                                <div className="rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                                    <FilterRail
                                        title={zh ? '筛选' : 'Filters'}
                                        activeCount={activeFilterCount}
                                        sections={filterSections}
                                        clearLabel={zh ? '清除' : 'Clear'}
                                        onClear={clearAllFilters}
                                    />
                                </div>
                            )}

                            {loading && items.length === 0 ? (
                                <AssetGrid>
                                    {Array.from({ length: 6 }).map((_, index) => (
                                        <CardSkeleton key={index} />
                                    ))}
                                </AssetGrid>
                            ) : error ? (
                                <EmptyState
                                    icon={<Layers className="h-10 w-10" />}
                                    title={zh ? '图列表加载失败' : 'Diagrams failed to load'}
                                    description={error}
                                    action={<Button size="sm" onClick={refetch}>{zh ? '重试' : 'Retry'}</Button>}
                                />
                            ) : items.length === 0 ? (
                                <EmptyMine locale={locale} hasSpaceFiles={spaceDiagramFiles.length > 0} />
                            ) : (
                                <AssetGrid>
                                    {items.map((diagram) => (
                                        <DiagramAssetCard
                                            key={diagram.id}
                                            diagram={diagram}
                                            locale={locale}
                                            onOpen={() => setDetailId(diagram.id)}
                                            onReindex={async () => {
                                                const { reindexDiagramSet } = await import(
                                                    '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
                                                )
                                                await reindexDiagramSet(diagram.id).catch(() => {})
                                                setTimeout(refetch, 1500)
                                            }}
                                        />
                                    ))}
                                </AssetGrid>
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
            </TabsContent>

            <TabsContent
                value="paradigms"
                className={paradigmWorkbenchActive ? 'mt-0 min-h-0 flex-1' : 'mt-0 min-h-0 flex-1 overflow-y-auto py-5'}
            >
                {paradigmWorkbenchActive ? (
                    <DiagramParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                ) : (
                    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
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

function SourceIcon({ sourceKind }: { sourceKind: DiagramSetRow['source_kind'] }) {
    if (sourceKind === 'builtin') return <Layers className="h-3 w-3" />
    if (sourceKind === 'ai_generated') return <GitFork className="h-3 w-3" />
    return <Pencil className="h-3 w-3" />
}

function diagramTags(diagram: DiagramSetRow): AssetCardTag[] {
    return [
        { key: 'engine', label: diagram.engine, variant: 'engine', value: diagram.engine },
        ...diagram.tags.slice(0, 4).map((tag) => ({
            key: `${tag.namespace}:${tag.tag}`,
            label: tag.tag,
            variant: tag.namespace === 'user' ? 'category' as const : 'neutral' as const,
            value: tag.tag,
        })),
    ]
}

function DiagramAssetCard({
    diagram,
    locale,
    onOpen,
    onReindex,
}: {
    diagram: DiagramSetRow
    locale: Locale
    onOpen: () => void
    onReindex: () => void
}) {
    const zh = locale === 'zh'
    const sourceLabel =
        diagram.source_kind === 'builtin'
            ? zh ? '内置' : 'Built-in'
            : diagram.source_kind === 'ai_generated'
              ? zh ? 'AI 生成' : 'AI generated'
              : zh ? '用户' : 'User'
    const visibilityLabel = diagram.visibility === 'public' ? (zh ? '公开' : 'Public') : zh ? '私有' : 'Private'

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
        }
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={handleKeyDown}
            className="h-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black/[0.12]"
            aria-label={diagram.name}
        >
            <AssetCard
                title={diagram.name}
                titleText={diagram.name}
                description={diagram.description || (zh ? '暂无描述' : 'No description')}
                typeLabel={zh ? '图' : 'Diagram'}
                typeIcon={<Layers className="h-3.5 w-3.5" />}
                typeIconClassName="border-sky-100 bg-sky-50 text-sky-700"
                updatedLabel={formatDate(diagram.updated_at, locale)}
                updatedTitle={formatDate(diagram.updated_at, locale)}
                tags={diagramTags(diagram)}
                footer={
                    <>
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                            <SourceIcon sourceKind={diagram.source_kind} />
                            <span className="truncate">{sourceLabel}</span>
                        </span>
                        <span className="text-neutral-300">•</span>
                        <span className="truncate">{visibilityLabel}</span>
                        <span className="ml-auto inline-flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
                            <button
                                type="button"
                                onClick={(event) => {
                                    event.stopPropagation()
                                    onReindex()
                                }}
                                className="rounded-md p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-950"
                                title={zh ? '重新索引' : 'Re-index'}
                                aria-label={zh ? '重新索引' : 'Re-index'}
                            >
                                <RefreshCcw className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={(event) => {
                                    event.stopPropagation()
                                    onOpen()
                                }}
                                className="rounded-md p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-950"
                                title={zh ? '编辑 / 详情' : 'Edit / details'}
                                aria-label={zh ? '编辑 / 详情' : 'Edit / details'}
                            >
                                <Pencil className="h-3.5 w-3.5" />
                            </button>
                        </span>
                    </>
                }
            />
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
            <section className="space-y-3 pt-2">
                <SectionTitle title={zh ? '来自我的 codeset' : 'From my codesets'} count={undefined} />
                <AssetGrid>
                    {Array.from({ length: 3 }).map((_, index) => (
                        <CardSkeleton key={index} />
                    ))}
                </AssetGrid>
            </section>
        )
    }
    if (files.length === 0) return null

    return (
        <section className="space-y-3 pt-2">
            <SectionTitle title={zh ? '来自我的 codeset' : 'From my codesets'} count={files.length} />
            <AssetGrid>
                {files.map((file) => (
                    <div
                        key={file.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onOpen(file)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                onOpen(file)
                            }
                        }}
                        className="h-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black/[0.12]"
                    >
                        <AssetCard
                            title={file.name}
                            titleText={file.name}
                            description={file.project_name}
                            typeLabel={zh ? 'codeset 图文件' : 'Codeset diagram file'}
                            typeIcon={<Layers className="h-3.5 w-3.5" />}
                            typeIconClassName="border-violet-100 bg-violet-50 text-violet-700"
                            updatedLabel={formatDate(file.updated_at, locale)}
                            updatedTitle={formatDate(file.updated_at, locale)}
                            tags={[
                                { key: 'kind', label: file.file_kind, variant: 'engine', value: file.file_kind },
                                { key: 'project', label: file.project_name, variant: 'neutral' },
                            ]}
                            footerItems={[
                                { key: 'source', label: zh ? '在 codeset 中打开' : 'Open in codeset' },
                                { key: 'path', label: file.path, title: file.path },
                            ]}
                        />
                    </div>
                ))}
            </AssetGrid>
        </section>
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
        <EmptyState
            icon={<Layers className="h-10 w-10" />}
            title={zh ? '你还没有自己的图' : 'You have no diagrams yet'}
            description={
                hasSpaceFiles
                    ? zh
                        ? '本页只显示你的图；下方仍会列出来自 codeset 的图文件。'
                        : 'This page shows your own diagrams; diagram files from codesets are still listed below.'
                    : zh
                      ? '平台预置示例图库已移到 Market，可以去 Market 浏览并一键 Fork，或直接新建一张图。'
                      : 'Platform sample diagrams live in the Market. Browse and fork from there, or create a new diagram.'
            }
            action={
                <div className="flex flex-wrap items-center justify-center gap-2">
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
            }
        />
    )
}
