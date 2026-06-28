'use client'

import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import {
    FolderGit2,
    Globe,
    History,
    LayoutGrid,
    List as ListIcon,
    Lock,
    Plus,
    Search,
    SlidersHorizontal,
    UploadCloud,
    X,
} from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { Tag } from '@/components/hf/Tag'
import { formatDate, cn } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { langColor } from '@/lib/lang-color'

type SortKey = 'updated' | 'created' | 'name_asc' | 'name_desc'
type ViewMode = 'grid' | 'list'

// 语言色点 langColor / LANG_COLORS 已抽到 @/lib/lang-color（便于单测，task 202606051346）

const UNKNOWN_LANG = '__unknown__' // 内部哨兵：无语言项归此桶

export default function ProjectsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [query, setQuery] = useState('')
    const [selectedLangs, setSelectedLangs] = useState<Set<string>>(new Set())
    const [selectedVis, setSelectedVis] = useState<Set<'public' | 'private'>>(new Set())
    const [selectedSource, setSelectedSource] = useState<Set<'git_url' | 'zip_upload'>>(new Set())
    const [sort, setSort] = useState<SortKey>('updated')
    const [viewMode, setViewMode] = useState<ViewMode>('grid')
    const [filtersOpen, setFiltersOpen] = useState(false) // 窄屏 facet 折叠

    // 视图模式 localStorage 持久（SSR 安全延迟读）
    useEffect(() => {
        if (typeof window === 'undefined') return
        const saved = window.localStorage.getItem('codesets.view')
        if (saved === 'grid' || saved === 'list') setViewMode(saved)
    }, [])
    const changeView = (v: ViewMode) => {
        setViewMode(v)
        if (typeof window !== 'undefined') window.localStorage.setItem('codesets.view', v)
    }

    const { data, isLoading, error } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list({ page_size: 100 }),
    })

    const projects = useMemo(() => data?.projects || [], [data?.projects])

    // facet 计数（从全量统计，静态）
    const langFacets = useMemo(() => {
        const counts = new Map<string, number>()
        for (const p of projects) {
            const key = p.language || UNKNOWN_LANG
            counts.set(key, (counts.get(key) || 0) + 1)
        }
        return Array.from(counts.entries())
            .map(([value, count]) => ({ value, count }))
            .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    }, [projects])

    const visFacets = useMemo(() => {
        const pub = projects.filter((p) => p.visibility === 'public').length
        return [
            { value: 'public' as const, count: pub },
            { value: 'private' as const, count: projects.length - pub },
        ]
    }, [projects])

    const sourceFacets = useMemo(() => {
        const git = projects.filter((p) => p.source_type === 'git_url').length
        return [
            { value: 'git_url' as const, count: git },
            { value: 'zip_upload' as const, count: projects.length - git },
        ]
    }, [projects])

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        const list = projects.filter((p) => {
            if (q) {
                const hay = [p.name, p.description || '', p.language || ''].join(' ').toLowerCase()
                if (!hay.includes(q)) return false
            }
            if (selectedLangs.size > 0 && !selectedLangs.has(p.language || UNKNOWN_LANG)) return false
            if (selectedVis.size > 0 && !selectedVis.has(p.visibility)) return false
            if (selectedSource.size > 0 && !selectedSource.has(p.source_type)) return false
            return true
        })
        const sorted = [...list]
        sorted.sort((a, b) => {
            switch (sort) {
                case 'name_asc':
                    return a.name.localeCompare(b.name)
                case 'name_desc':
                    return b.name.localeCompare(a.name)
                case 'created':
                    return (b.created_at || '').localeCompare(a.created_at || '')
                case 'updated':
                default:
                    return (b.updated_at || '').localeCompare(a.updated_at || '')
            }
        })
        return sorted
    }, [projects, query, selectedLangs, selectedVis, selectedSource, sort])

    const activeFilterCount = selectedLangs.size + selectedVis.size + selectedSource.size
    const langLabel = (v: string) => (v === UNKNOWN_LANG ? (zh ? '未知' : 'Unknown') : v)
    const visLabel = (v: 'public' | 'private') =>
        v === 'public' ? (zh ? '公开' : 'Public') : zh ? '私有' : 'Private'
    const sourceLabel = (v: 'git_url' | 'zip_upload') =>
        v === 'git_url' ? (zh ? 'Git 仓库' : 'Git') : zh ? '上传' : 'Upload'

    const toggleSet = <T,>(setter: Dispatch<SetStateAction<Set<T>>>, val: T) =>
        setter((prev) => {
            const next = new Set(prev)
            if (next.has(val)) next.delete(val)
            else next.add(val)
            return next
        })
    const clearAll = () => {
        setSelectedLangs(new Set())
        setSelectedVis(new Set())
        setSelectedSource(new Set())
    }

    const filterSections: FilterRailSection[] = [
        {
            id: 'language',
            title: zh ? '语言' : 'Language',
            items: langFacets.map((f) => ({
                id: f.value,
                label: langLabel(f.value),
                selected: selectedLangs.has(f.value),
                onToggle: () => toggleSet(setSelectedLangs, f.value),
                count: f.count,
                color: langColor(f.value === UNKNOWN_LANG ? undefined : f.value),
            })),
        },
        {
            id: 'visibility',
            title: zh ? '可见性' : 'Visibility',
            items: visFacets.map((f) => ({
                id: f.value,
                label: visLabel(f.value),
                selected: selectedVis.has(f.value),
                onToggle: () => toggleSet(setSelectedVis, f.value),
                count: f.count,
                icon: f.value === 'public' ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
            })),
        },
        {
            id: 'source',
            title: zh ? '来源' : 'Source',
            items: sourceFacets.map((f) => ({
                id: f.value,
                label: sourceLabel(f.value),
                selected: selectedSource.has(f.value),
                onToggle: () => toggleSet(setSelectedSource, f.value),
                count: f.count,
                icon: f.value === 'git_url' ? <FolderGit2 className="h-3.5 w-3.5" /> : <UploadCloud className="h-3.5 w-3.5" />,
            })),
        },
    ]

    const countLabel = `${filtered.length}${projects.length !== filtered.length ? ` / ${projects.length}` : ''} ${
        zh ? '个代码集' : 'codesets'
    }`

    const newProjectButton = (
        <Link href="/codesets/new" className="shrink-0">
            <Button size="sm" className="h-9 gap-1.5 rounded-full px-3.5">
                <Plus className="h-4 w-4" />
                {t('layout.newProject')}
            </Button>
        </Link>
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
            <FilterRail
                title={zh ? '筛选' : 'Filters'}
                activeCount={activeFilterCount}
                sections={filterSections}
                clearLabel={zh ? '清除' : 'Clear'}
                onClear={clearAll}
                className="no-scrollbar hidden lg:col-span-3 lg:block lg:sticky lg:top-6 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
            />

            <main className="min-w-0 lg:col-span-9">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <div className="flex items-baseline gap-2 text-lg">
                        <h1 className="font-semibold">{t('projects.title')}</h1>
                        <span className="text-sm font-normal text-gray-400">{countLabel}</span>
                    </div>

                    <div className="relative min-w-0 flex-1 sm:max-w-xs">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                            placeholder={t('projects.searchPlaceholder')}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </div>

                    <button type="button" onClick={() => setFiltersOpen((v) => !v)} className="btn rounded-full lg:hidden">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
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
                            onChange={(e) => setSort(e.target.value as SortKey)}
                            className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                        >
                            <option value="updated">{zh ? '最近更新' : 'Recently updated'}</option>
                            <option value="created">{zh ? '最近创建' : 'Recently created'}</option>
                            <option value="name_asc">{zh ? '名称 A-Z' : 'Name A-Z'}</option>
                            <option value="name_desc">{zh ? '名称 Z-A' : 'Name Z-A'}</option>
                        </select>
                    </label>

                    <div className="inline-flex h-9 shrink-0 items-center rounded-full border border-gray-200 bg-white p-0.5 text-gray-500 dark:border-gray-700 dark:bg-gray-950">
                        <button
                            type="button"
                            onClick={() => changeView('grid')}
                            aria-label={zh ? '网格视图' : 'Grid view'}
                            title={zh ? '网格视图' : 'Grid view'}
                            className={cn(
                                'rounded-full p-1.5 transition-colors',
                                viewMode === 'grid' ? 'bg-gray-950 text-white dark:bg-gray-100 dark:text-gray-950' : 'hover:text-gray-950 dark:hover:text-white'
                            )}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => changeView('list')}
                            aria-label={zh ? '列表视图' : 'List view'}
                            title={zh ? '列表视图' : 'List view'}
                            className={cn(
                                'rounded-full p-1.5 transition-colors',
                                viewMode === 'list' ? 'bg-gray-950 text-white dark:bg-gray-100 dark:text-gray-950' : 'hover:text-gray-950 dark:hover:text-white'
                            )}
                        >
                            <ListIcon className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    {newProjectButton}
                </div>

                {filtersOpen && (
                    <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                        <FilterRail
                            title={zh ? '筛选' : 'Filters'}
                            activeCount={activeFilterCount}
                            sections={filterSections}
                            clearLabel={zh ? '清除' : 'Clear'}
                            onClear={clearAll}
                        />
                    </div>
                )}

                {activeFilterCount > 0 && (
                    <div className="mb-3 flex flex-wrap items-center gap-1.5">
                        {Array.from(selectedLangs).map((v) => (
                            <FilterChip key={`l-${v}`} onRemove={() => toggleSet(setSelectedLangs, v)} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                <span className="h-2 w-2 rounded-full" style={{ background: langColor(v === UNKNOWN_LANG ? undefined : v) }} />
                                {langLabel(v)}
                            </FilterChip>
                        ))}
                        {Array.from(selectedVis).map((v) => (
                            <FilterChip key={`v-${v}`} onRemove={() => toggleSet(setSelectedVis, v)} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                {visLabel(v)}
                            </FilterChip>
                        ))}
                        {Array.from(selectedSource).map((v) => (
                            <FilterChip key={`s-${v}`} onRemove={() => toggleSet(setSelectedSource, v)} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                {sourceLabel(v)}
                            </FilterChip>
                        ))}
                        <button type="button" onClick={clearAll} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {zh ? '清除全部' : 'Clear all'}
                        </button>
                    </div>
                )}

                {filtered.length === 0 ? (
                    <EmptyState
                        icon={<FolderGit2 className="h-10 w-10" />}
                        title={t('projects.emptyMatched')}
                        description={projects.length === 0 ? t('projects.emptyCreate') : t('projects.emptyAdjust')}
                        action={
                            projects.length === 0 ? (
                                <Link href="/codesets/new">
                                    <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                                        <Plus className="h-3.5 w-3.5" />
                                        {t('projects.createProject')}
                                    </Button>
                                </Link>
                            ) : undefined
                        }
                    />
                ) : viewMode === 'grid' ? (
                    <AssetGrid>
                        {filtered.map((p) => (
                            <CodesetCard
                                key={p.id}
                                project={p}
                                noDesc={t('common.noDescription')}
                                locale={locale}
                                zh={zh}
                                sourceLabel={sourceLabel}
                                visLabel={visLabel}
                            />
                        ))}
                    </AssetGrid>
                ) : (
                    <div className="flex flex-col divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-950">
                        {filtered.map((p) => (
                            <CodesetRow
                                key={p.id}
                                project={p}
                                noDesc={t('common.noDescription')}
                                locale={locale}
                                zh={zh}
                                sourceLabel={sourceLabel}
                                visLabel={visLabel}
                            />
                        ))}
                    </div>
                )}
            </main>
        </div>
    )
}

function FilterChip({
    children,
    onRemove,
    removeLabel,
}: {
    children: ReactNode
    onRemove: () => void
    removeLabel: string
}) {
    return (
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-black/[0.08] bg-neutral-50 py-0.5 pl-2.5 pr-1 text-[12px] text-neutral-800">
            <span className="inline-flex min-w-0 items-center gap-1.5">{children}</span>
            <button
                type="button"
                onClick={onRemove}
                aria-label={removeLabel}
                className="rounded-full p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}

function SourceIcon({ sourceType }: { sourceType: Project['source_type'] }) {
    return sourceType === 'git_url' ? <FolderGit2 className="h-3 w-3" /> : <UploadCloud className="h-3 w-3" />
}

function VisibilityIcon({ visibility }: { visibility: Project['visibility'] }) {
    return visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />
}

function CodesetCard({
    project,
    noDesc,
    locale,
    zh,
    sourceLabel,
    visLabel,
}: {
    project: Project
    noDesc: string
    locale: Locale
    zh: boolean
    sourceLabel: (v: 'git_url' | 'zip_upload') => string
    visLabel: (v: 'public' | 'private') => string
}) {
    const language = project.language || (zh ? '未知' : 'Unknown')

    return (
        <Link href={`/codesets/${project.id}`} className="overview-card-wrapper group block p-3" aria-label={project.name}>
            <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: langColor(project.language) }} />
                <h3 className="min-w-0 flex-1 truncate font-mono text-[15px] font-semibold text-black group-hover:text-blue-700 dark:text-gray-100 dark:group-hover:text-blue-400" title={project.name}>
                    {project.name}
                </h3>
                <span className="flex flex-none items-center gap-1 text-[10px] text-gray-400">
                    <VisibilityIcon visibility={project.visibility} />
                    <span>{visLabel(project.visibility)}</span>
                </span>
            </div>
            <p className="mt-1 line-clamp-2 min-h-[32px] text-xs leading-5 text-gray-500">
                {project.description || noDesc}
            </p>
            <div className="mt-2 flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-gray-400">
                <span className="uppercase tracking-wide">{language}</span>
                <span className="text-gray-300">•</span>
                <span>{sourceLabel(project.source_type)}</span>
                <span className="text-gray-300">•</span>
                <span>{formatDate(project.updated_at, locale)}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1">
                {project.language && <Tag label={project.language} variant="language" value={project.language} />}
                <span className="tag tag-gray">
                    <SourceIcon sourceType={project.source_type} />
                    {sourceLabel(project.source_type)}
                </span>
                <span className={cn('tag', project.visibility === 'public' ? 'tag-blue' : 'tag-gray')}>
                    <VisibilityIcon visibility={project.visibility} />
                    {visLabel(project.visibility)}
                </span>
            </div>
        </Link>
    )
}

function CodesetRow({
    project,
    noDesc,
    locale,
    zh,
    sourceLabel,
    visLabel,
}: {
    project: Project
    noDesc: string
    locale: Locale
    zh: boolean
    sourceLabel: (v: 'git_url' | 'zip_upload') => string
    visLabel: (v: 'public' | 'private') => string
}) {
    return (
        <Link href={`/codesets/${project.id}`} className="group block">
            <div className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50/80">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-700">
                    <FolderGit2 className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="truncate text-[15px] font-semibold leading-snug text-neutral-950 transition-colors group-hover:text-primary">
                            {project.name}
                        </h3>
                        <span className="hidden shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600 sm:inline-flex">
                            <VisibilityIcon visibility={project.visibility} />
                            {visLabel(project.visibility)}
                        </span>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] leading-relaxed text-neutral-500">
                        {project.description || noDesc}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 md:hidden">
                        {project.language && <Tag label={project.language} variant="language" value={project.language} />}
                        <span className="inline-flex h-5 items-center gap-1 rounded-full border border-black/[0.06] bg-neutral-50 px-2 text-[11px] text-neutral-600">
                            <SourceIcon sourceType={project.source_type} />
                            {sourceLabel(project.source_type)}
                        </span>
                    </div>
                </div>
                <div className="hidden shrink-0 items-center gap-3 text-[11px] text-neutral-500 md:flex">
                    {project.language && <Tag label={project.language} variant="language" value={project.language} />}
                    <span className="inline-flex items-center gap-1.5">
                        <SourceIcon sourceType={project.source_type} />
                        {sourceLabel(project.source_type)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <History className="h-3 w-3" />
                        {formatDate(project.updated_at, locale)}
                    </span>
                </div>
                <span className="sr-only">{zh ? '打开代码集' : 'Open codeset'}</span>
            </div>
        </Link>
    )
}
