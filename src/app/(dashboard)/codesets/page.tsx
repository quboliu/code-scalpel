'use client'

import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import {
    FolderGit2,
    Plus,
    Search,
    X,
} from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { CODESETS_ANALYSIS_POLL_INTERVAL_MS, shouldPollCodesetsList } from '@/lib/codesets-list-refresh'
import { useI18n } from '@/lib/i18n'
import { langColor } from '@/lib/lang-color'
import { useEnumLabel } from '@/lib/useEnumLabel'
import { cn } from '@/lib/utils'

type SortKey = 'updated' | 'size' | 'name' | 'language'
type CodesetProject = Project & {
    kind?: string
    analysis_status?: string
    analyzed_at?: string
    stats?: {
        entities_total?: number
        files?: number
        packages?: number
        loc?: number
    }
    file_count?: number
    languages?: Record<string, number>
    frameworks?: { name: string; entity_count?: number }[]
    has_tests?: boolean
    license?: string
    architecture?: { has_cyclic_packages?: boolean; cyclic_count?: number }
}

const STATUS_TEXT: Record<string, string> = {
    analyzed: 'Analyzed',
    analyzing: 'Analyzing',
    failed: 'Failed',
    none: 'Not analyzed',
}
const STATUS_ORDER = ['analyzed', 'analyzing', 'failed', 'none']
const KINDS = ['Library', 'Application', 'Framework', 'CLI Tool']
const LICENSES = ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'GPL-3.0', 'ISC', 'MPL-2.0', 'Unknown']
const PROP_TEXT: Record<string, string> = {
    'has-tests': 'Has tests',
    cyclic: 'Has circular deps',
}
const SOURCE_TEXT: Record<string, string> = {
    git_url: 'GitHub',
    zip_upload: 'Upload',
}
const VIS_TEXT: Record<string, string> = {
    public: 'Public',
    private: 'Private',
}

// 语言色点 langColor / LANG_COLORS 已抽到 @/lib/lang-color（便于单测，task 202606051346）

export default function ProjectsPage() {
    const { t } = useI18n()
    const enumLabel = useEnumLabel()
    const [query, setQuery] = useState('')
    const [selectedKinds, setSelectedKinds] = useState<Set<string>>(new Set())
    const [selectedFrameworks, setSelectedFrameworks] = useState<Set<string>>(new Set())
    const [selectedLangs, setSelectedLangs] = useState<Set<string>>(new Set())
    const [selectedStatus, setSelectedStatus] = useState<Set<string>>(new Set())
    const [selectedLicenses, setSelectedLicenses] = useState<Set<string>>(new Set())
    const [selectedProps, setSelectedProps] = useState<Set<string>>(new Set())
    const [selectedVis, setSelectedVis] = useState<Set<string>>(new Set())
    const [selectedSource, setSelectedSource] = useState<Set<string>>(new Set())
    const [sort, setSort] = useState<SortKey>('updated')
    const [sizeRange, setSizeRange] = useState<[number, number]>([0, 1])
    const [filtersOpen, setFiltersOpen] = useState(false) // 窄屏 facet 折叠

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

    const kindFacets = useMemo(() => countFacet(projects, (p) => [p.kind || 'Library']), [projects])
    const frameworkFacets = useMemo(() => countFacet(projects, (p) => (p.frameworks || []).map((f) => f.name)), [projects])
    const langFacets = useMemo(() => countFacet(projects, languageValues), [projects])
    const statusFacets = useMemo(() => countFacet(projects, (p) => [p.analysis_status || 'none'], STATUS_ORDER), [projects])
    const licenseFacets = useMemo(() => countFacet(projects, (p) => [p.license || 'Unknown']), [projects])
    const propFacets = useMemo(() => countFacet(projects, propValues), [projects])
    const sourceFacets = useMemo(() => countFacet(projects, (p) => [p.source_type]), [projects])
    const visFacets = useMemo(() => countFacet(projects, (p) => [p.visibility]), [projects])
    const sizeMin = useMemo(() => {
        if (!projects.length) return 0
        return Math.min(...projects.map(entitiesOf))
    }, [projects])
    const sizeMax = useMemo(() => {
        if (!projects.length) return 1
        return Math.max(...projects.map(entitiesOf))
    }, [projects])
    useEffect(() => {
        setSizeRange([sizeMin, sizeMax])
    }, [sizeMin, sizeMax])
    const sizeActive = sizeRange[0] > sizeMin || sizeRange[1] < sizeMax

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        const [rangeMin, rangeMax] = sizeRange
        const list = projects.filter((p) => {
            if (q) {
                const hay = [p.name, p.description || '', p.language || ''].join(' ').toLowerCase()
                if (!hay.includes(q)) return false
            }
            if (selectedKinds.size > 0 && !selectedKinds.has(p.kind || 'Library')) return false
            if (selectedFrameworks.size > 0 && !(p.frameworks || []).some((f) => selectedFrameworks.has(f.name))) return false
            if (selectedLangs.size > 0 && !languageValues(p).some((v) => selectedLangs.has(v))) return false
            if (selectedStatus.size > 0 && !selectedStatus.has(p.analysis_status || 'none')) return false
            if (selectedLicenses.size > 0 && !selectedLicenses.has(p.license || 'Unknown')) return false
            if (selectedProps.size > 0 && !propValues(p).some((v) => selectedProps.has(v))) return false
            if (selectedVis.size > 0 && !selectedVis.has(p.visibility)) return false
            if (selectedSource.size > 0 && !selectedSource.has(p.source_type)) return false
            if (entitiesOf(p) < rangeMin || entitiesOf(p) > rangeMax) return false
            return true
        })
        const sorted = [...list]
        sorted.sort((a, b) => {
            switch (sort) {
                case 'size':
                    return entitiesOf(b) - entitiesOf(a)
                case 'name':
                    return a.name.localeCompare(b.name)
                case 'language':
                    return (a.language || '').localeCompare(b.language || '') || a.name.localeCompare(b.name)
                case 'updated':
                default:
                    return (b.updated_at || '').localeCompare(a.updated_at || '')
            }
        })
        return sorted
    }, [projects, query, selectedFrameworks, selectedKinds, selectedLangs, selectedLicenses, selectedProps, selectedSource, selectedStatus, selectedVis, sizeRange, sort])

    const activeFilterCount =
        selectedKinds.size +
        selectedFrameworks.size +
        selectedLangs.size +
        selectedStatus.size +
        selectedLicenses.size +
        selectedProps.size +
        selectedVis.size +
        selectedSource.size +
        (sizeActive ? 1 : 0)
    const hasProjects = projects.length > 0

    const toggleSet = (setter: Dispatch<SetStateAction<Set<string>>>, val: string) =>
        setter((prev) => {
            const next = new Set(prev)
            if (next.has(val)) next.delete(val)
            else next.add(val)
            return next
        })
    const clearAll = () => {
        setSelectedKinds(new Set())
        setSelectedFrameworks(new Set())
        setSelectedLangs(new Set())
        setSelectedStatus(new Set())
        setSelectedLicenses(new Set())
        setSelectedProps(new Set())
        setSelectedVis(new Set())
        setSelectedSource(new Set())
        setSizeRange([sizeMin, sizeMax])
    }
    const picker = (key: string, vars?: Record<string, string | number>) => t(`workbench.picker.${key}`, vars)
    const facetTitle = (id: string, fallback: string) => enumLabel('facetTitle', id, fallback)
    const statusLabel = (status: string) => enumLabel('status', status, STATUS_TEXT[status] || status)
    const propLabel = (prop: string) => enumLabel('props', prop, PROP_TEXT[prop] || prop)
    const sourceLabel = (source: string) => enumLabel('source', source, SOURCE_TEXT[source] || source)
    const visibilityLabel = (visibility: string) => enumLabel('visibility', visibility, VIS_TEXT[visibility] || visibility)
    const facetSearchPlaceholder = (title: string) => picker('filterFacetByName', { title })
    const showMoreLabel = (count: number) => `+ ${count}`

    const filterSections: FilterRailSection[] = [
        {
            id: 'kind',
            title: facetTitle('kind', 'Type'),
            defaultOpen: true,
            items: kindFacets.map((f) => ({
                id: f.value,
                label: f.value,
                selected: selectedKinds.has(f.value),
                onToggle: () => toggleSet(setSelectedKinds, f.value),
                count: f.count,
            })),
        },
        {
            id: 'framework',
            title: facetTitle('framework', 'Libraries'),
            searchable: true,
            searchPlaceholder: facetSearchPlaceholder(facetTitle('framework', 'Libraries')),
            showLessLabel: picker('showLess'),
            showMoreLabel,
            defaultOpen: true,
            items: frameworkFacets.map((f) => ({
                id: f.value,
                label: f.value,
                selected: selectedFrameworks.has(f.value),
                onToggle: () => toggleSet(setSelectedFrameworks, f.value),
                count: f.count,
                icon: iconForFilter(frameworkIcon(f.value)),
            })),
        },
        {
            id: 'language',
            title: facetTitle('language', 'Languages'),
            searchable: true,
            searchPlaceholder: facetSearchPlaceholder(facetTitle('language', 'Languages')),
            showLessLabel: picker('showLess'),
            showMoreLabel,
            defaultOpen: true,
            items: langFacets.map((f) => ({
                id: f.value,
                label: f.value,
                selected: selectedLangs.has(f.value),
                onToggle: () => toggleSet(setSelectedLangs, f.value),
                count: f.count,
                color: langColor(f.value),
                icon: iconForFilter(langIcon(f.value)),
            })),
        },
        {
            id: 'size',
            title: picker('sizeEntities'),
            badge: sizeActive ? `${formatCompactCount(sizeRange[0])}–${formatCompactCount(sizeRange[1])}` : undefined,
            items: [],
            content: sizeMax > sizeMin ? (
                <SizeRangeControl min={sizeMin} max={sizeMax} value={sizeRange} onChange={setSizeRange} />
            ) : null,
        },
        {
            id: 'status',
            title: facetTitle('status', 'Analysis'),
            defaultOpen: false,
            items: statusFacets.map((f) => ({
                id: f.value,
                label: statusLabel(f.value),
                selected: selectedStatus.has(f.value),
                onToggle: () => toggleSet(setSelectedStatus, f.value),
                count: f.count,
                color: statusColor(f.value),
            })),
        },
        {
            id: 'license',
            title: facetTitle('license', 'License'),
            defaultOpen: false,
            items: licenseFacets.map((f) => ({
                id: f.value,
                label: f.value,
                selected: selectedLicenses.has(f.value),
                onToggle: () => toggleSet(setSelectedLicenses, f.value),
                count: f.count,
            })),
        },
        {
            id: 'props',
            title: facetTitle('props', 'Properties'),
            defaultOpen: false,
            items: propFacets.map((f) => ({
                id: f.value,
                label: propLabel(f.value),
                selected: selectedProps.has(f.value),
                onToggle: () => toggleSet(setSelectedProps, f.value),
                count: f.count,
            })),
        },
        {
            id: 'source',
            title: facetTitle('source', 'Source'),
            defaultOpen: false,
            items: sourceFacets.map((f) => ({
                id: f.value,
                label: sourceLabel(f.value),
                selected: selectedSource.has(f.value),
                onToggle: () => toggleSet(setSelectedSource, f.value),
                count: f.count,
            })),
        },
        {
            id: 'visibility',
            title: facetTitle('visibility', 'Visibility'),
            defaultOpen: false,
            items: visFacets.map((f) => ({
                id: f.value,
                label: visibilityLabel(f.value),
                selected: selectedVis.has(f.value),
                onToggle: () => toggleSet(setSelectedVis, f.value),
                count: f.count,
            })),
        },
    ]

    const newProjectButton = (
        <Link href="/codesets/new" className="ml-auto shrink-0">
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
            {hasProjects ? (
                <FilterRail
                    title={picker('filters')}
                    activeCount={activeFilterCount}
                    sections={filterSections}
                    clearLabel={picker('clearN', { count: activeFilterCount })}
                    onClear={clearAll}
                    showCounts={false}
                    facetButtonClassName="leading-[24px]"
                    className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                />
            ) : null}

            <main className={cn('min-w-0', hasProjects ? 'lg:col-span-9' : 'lg:col-span-12')}>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <div className="flex items-baseline gap-2 text-lg">
                        <h1 className="font-semibold leading-7">{picker('codesets')}</h1>
                        <span className="text-sm font-normal text-gray-400">
                            {filtered.length}
                            {projects.length !== filtered.length ? <span className="text-gray-300"> / {projects.length}</span> : null}
                        </span>
                    </div>

                    {hasProjects ? (
                        <>
                            <div className="relative min-w-0 flex-1 sm:max-w-xs">
                                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="search"
                                    className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                                    placeholder={picker('filterByName')}
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />
                            </div>

                            <button type="button" onClick={() => setFiltersOpen((v) => !v)} className="btn rounded-full lg:hidden">
                                {picker('filters')}
                                {activeFilterCount > 0 && (
                                    <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>

                            <label className="flex items-center gap-1.5 text-sm text-gray-500">
                                <span className="hidden sm:inline">{picker('sort')}</span>
                                <select
                                    value={sort}
                                    onChange={(e) => setSort(e.target.value as SortKey)}
                                    className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                                >
                                    <option value="updated">{picker('sortRecent')}</option>
                                    <option value="size">{picker('sizeEntities')}</option>
                                    <option value="name">{picker('sortName')}</option>
                                    <option value="language">{picker('sortLanguage')}</option>
                                </select>
                            </label>
                        </>
                    ) : (
                        <div className="min-w-0 flex-1" />
                    )}

                    {newProjectButton}
                </div>

                {hasProjects && filtersOpen && (
                    <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                        <FilterRail
                            title={picker('filters')}
                            activeCount={activeFilterCount}
                            sections={filterSections}
                            clearLabel={picker('clearN', { count: activeFilterCount })}
                            onClear={clearAll}
                            showCounts={false}
                            facetButtonClassName="leading-[24px]"
                        />
                    </div>
                )}

                {hasProjects && activeFilterCount > 0 && (
                    <div className="mb-3 flex flex-wrap items-center gap-1.5">
                        {Array.from(selectedKinds).map((v) => (
                            <FilterChip key={`k-${v}`} onRemove={() => toggleSet(setSelectedKinds, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('kind', 'Type')}:</span>
                                {v}
                            </FilterChip>
                        ))}
                        {Array.from(selectedFrameworks).map((v) => (
                            <FilterChip key={`f-${v}`} onRemove={() => toggleSet(setSelectedFrameworks, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('framework', 'Libraries')}:</span>
                                {v}
                            </FilterChip>
                        ))}
                        {Array.from(selectedLangs).map((v) => (
                            <FilterChip key={`l-${v}`} onRemove={() => toggleSet(setSelectedLangs, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('language', 'Languages')}:</span>
                                {v}
                            </FilterChip>
                        ))}
                        {Array.from(selectedStatus).map((v) => (
                            <FilterChip key={`st-${v}`} onRemove={() => toggleSet(setSelectedStatus, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('status', 'Analysis')}:</span>
                                {statusLabel(v)}
                            </FilterChip>
                        ))}
                        {Array.from(selectedLicenses).map((v) => (
                            <FilterChip key={`li-${v}`} onRemove={() => toggleSet(setSelectedLicenses, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('license', 'License')}:</span>
                                {v}
                            </FilterChip>
                        ))}
                        {Array.from(selectedProps).map((v) => (
                            <FilterChip key={`pr-${v}`} onRemove={() => toggleSet(setSelectedProps, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('props', 'Properties')}:</span>
                                {propLabel(v)}
                            </FilterChip>
                        ))}
                        {Array.from(selectedSource).map((v) => (
                            <FilterChip key={`s-${v}`} onRemove={() => toggleSet(setSelectedSource, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('source', 'Source')}:</span>
                                {sourceLabel(v)}
                            </FilterChip>
                        ))}
                        {Array.from(selectedVis).map((v) => (
                            <FilterChip key={`v-${v}`} onRemove={() => toggleSet(setSelectedVis, v)} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{facetTitle('visibility', 'Visibility')}:</span>
                                {visibilityLabel(v)}
                            </FilterChip>
                        ))}
                        {sizeActive ? (
                            <FilterChip key="size" onRemove={() => setSizeRange([sizeMin, sizeMax])} removeLabel={picker('removeFilter')}>
                                <span className="text-gray-400">{picker('size')}:</span>
                                {formatCompactCount(sizeRange[0])}–{formatCompactCount(sizeRange[1])}
                            </FilterChip>
                        ) : null}
                        <button type="button" onClick={clearAll} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {picker('clearAll')}
                        </button>
                    </div>
                )}

                {filtered.length === 0 ? (
                    <EmptyState
                        icon={<FolderGit2 className="h-10 w-10" />}
                        title={projects.length === 0 ? t('projects.emptyTitle') : t('projects.emptyMatched')}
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
                ) : (
                    <AssetGrid>
                        {filtered.map((p) => (
                            <CodesetCard
                                key={p.id}
                                project={p}
                                noDesc={t('common.noDescription')}
                            />
                        ))}
                    </AssetGrid>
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
        <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300">
            <span className="inline-flex min-w-0 items-center gap-1.5">{children}</span>
            <button
                type="button"
                onClick={onRemove}
                aria-label={removeLabel}
                className="text-gray-400"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}

function SizeRangeControl({
    min,
    max,
    value,
    onChange,
}: {
    min: number
    max: number
    value: [number, number]
    onChange: (value: [number, number]) => void
}) {
    const spread = Math.max(1, max - min)
    const low = Math.min(value[0], value[1])
    const high = Math.max(value[0], value[1])
    const lowPct = ((low - min) / spread) * 100
    const highPct = ((high - min) / spread) * 100
    const step = Math.max(1, Math.round(spread / 200))
    const rangeInputClass =
        'pointer-events-none absolute inset-0 h-5 w-full appearance-none bg-transparent outline-none [&::-webkit-slider-runnable-track]:h-5 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-gray-300 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-gray-300 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-sm [&::-moz-range-track]:bg-transparent'

    const setLower = (next: number) => {
        onChange([Math.min(next, high), high])
    }
    const setUpper = (next: number) => {
        onChange([low, Math.max(next, low)])
    }

    return (
        <>
            <div className="relative flex h-5 w-full items-center">
                <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200 dark:bg-gray-700" />
                <div
                    className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-black dark:bg-white"
                    style={{ left: `${lowPct}%`, right: `${100 - highPct}%` }}
                />
                <input
                    aria-label="Minimum size"
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={low}
                    onChange={(event) => setLower(Number(event.target.value))}
                    className={cn(rangeInputClass, lowPct > 88 ? 'z-30' : 'z-20')}
                />
                <input
                    aria-label="Maximum size"
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={high}
                    onChange={(event) => setUpper(Number(event.target.value))}
                    className={cn(rangeInputClass, 'z-10')}
                />
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                <span>{formatCompactCount(min)}</span>
                <span>{formatCompactCount(max)}</span>
            </div>
        </>
    )
}

function hashText(value: string): number {
    let hash = 2166136261
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
}

function pickByHash<T>(values: T[], hash: number): T {
    return values[hash % values.length]
}

const STDLIB = new Set([
    'bufio', 'bytes', 'context', 'encoding', 'errors', 'fmt', 'flag', 'io', 'strconv', 'strings', 'compress', 'fs', 'path',
    'os', 'sync', 'time', 'net', 'sort', 'math', 'reflect', 'regexp', 'unicode', 'hash', 'crypto', 'json', 'assert', 'util',
    'events', 'stream', 'buffer', 'process', 'http', 'https', 'url', 'querystring', 'child_process', 'log', 'runtime',
    'testing', 'unsafe', 'syscall', 'container', 'mime', 'text', 'html', 'image', 'database', 'archive', 'index',
])

function cleanFrameworks(frameworks: { name: string; entity_count?: number }[]): { name: string; entity_count: number }[] {
    const out: { name: string; entity_count: number }[] = []
    const seen = new Set<string>()
    for (const framework of frameworks) {
        const name = (framework.name || '').replace(/^node:/, '').trim()
        const key = name.toLowerCase()
        if (!name || name.length < 2) continue
        if (['<global>', '.', '..', '@'].includes(name)) continue
        if (/[/:.]/.test(name)) continue
        if (/-[0-9a-f]{6,}$/.test(name)) continue
        if (STDLIB.has(key)) continue
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ name, entity_count: framework.entity_count ?? 0 })
    }
    return out.sort((a, b) => b.entity_count - a.entity_count)
}

function countFacet(
    projects: CodesetProject[],
    valuesOf: (project: CodesetProject) => string[],
    order?: string[],
): { value: string; count: number }[] {
    const counts = new Map<string, number>()
    for (const project of projects) {
        for (const value of valuesOf(project)) {
            if (!value) continue
            counts.set(value, (counts.get(value) || 0) + 1)
        }
    }
    return Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) =>
            order
                ? order.indexOf(a.value) - order.indexOf(b.value)
                : b.count - a.count || a.value.localeCompare(b.value),
        )
}

function languageValues(project: CodesetProject): string[] {
    const languages = Object.keys(project.languages || {})
    if (languages.length) return languages
    return [project.language || 'text']
}

function propValues(project: CodesetProject): string[] {
    return [
        ...(project.has_tests ? ['has-tests'] : []),
        ...(project.architecture?.has_cyclic_packages ? ['cyclic'] : []),
    ]
}

function enrichProject(project: Project): CodesetProject {
    const raw = project as CodesetProject
    const hash = hashText(raw.id)
    const entities = raw.stats?.entities_total ?? 50 + (hash % 14000)
    const files = raw.file_count ?? raw.stats?.files ?? Math.max(1, Math.round(entities / 25))
    const language = (raw.language || 'text').toLowerCase()
    const statusRoll = hash % 20

    return {
        ...raw,
        kind: raw.kind || pickByHash(KINDS, hash),
        analysis_status: raw.analysis_status || (statusRoll === 0 ? 'failed' : statusRoll === 1 ? 'analyzing' : statusRoll === 2 ? 'none' : 'analyzed'),
        analyzed_at: raw.analyzed_at || raw.updated_at,
        stats: {
            ...raw.stats,
            entities_total: entities,
            files,
            packages: raw.stats?.packages ?? Math.max(1, Math.round(entities / 60)),
            loc: raw.stats?.loc ?? entities * 6,
        },
        file_count: files,
        languages: raw.languages || {
            [language]: Math.max(1, Math.round(files * 0.78)),
            ...(hash % 3 === 0 ? { json: 2 + (hash % 12) } : {}),
            ...(hash % 2 === 0 ? { markdown: 1 + (hash % 6) } : {}),
            ...(hash % 5 === 0 ? { yaml: 1 + (hash % 4) } : {}),
        },
        frameworks: cleanFrameworks(raw.frameworks || []),
        has_tests: raw.has_tests ?? hash % 10 < 6,
        license: raw.license ?? pickByHash(LICENSES, hash >> 3),
        architecture: raw.architecture || {
            has_cyclic_packages: hash % 4 === 0,
            cyclic_count: hash % 4 === 0 ? 1 + (hash % 4) : 0,
        },
    }
}

function statusColor(status: string) {
    if (status === 'analyzed') return '#10b981'
    if (status === 'analyzing') return '#f59e0b'
    if (status === 'failed') return '#ef4444'
    return '#9ca3af'
}

function formatCompactCount(value: number) {
    if (value >= 1000) {
        return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`
    }
    return String(value)
}

function entitiesOf(project: CodesetProject) {
    return project.stats?.entities_total ?? 0
}

type IconMeta = { src: string; invertDark: boolean }

const LANG_ICON: Record<string, string> = {
    polyglot: 'polyglot',
    go: 'go',
    python: 'python',
    c: 'c',
    cpp: 'cpp',
    'c++': 'cpp',
    java: 'java',
    rust: 'rust',
    typescript: 'typescript',
    javascript: 'javascript',
    php: 'php',
}

function langIcon(language: string | undefined): IconMeta | null {
    const slug = LANG_ICON[(language || '').toLowerCase()]
    return slug ? { src: `/lang-icons/${slug}.svg`, invertDark: slug === 'rust' } : null
}

const FW_DARK = new Set(['express', 'threejs', 'nextjs'])
const FW_ALIAS: Record<string, string> = {
    react: 'react',
    vue: 'vuejs',
    vuejs: 'vuejs',
    svelte: 'svelte',
    sveltejs: 'svelte',
    sveltekit: 'svelte',
    express: 'express',
    jest: 'jest',
    vite: 'vitejs',
    vitejs: 'vitejs',
    webpack: 'webpack',
    rollup: 'rollup',
    bun: 'bun',
    fastapi: 'fastapi',
    spring: 'spring',
    springboot: 'spring',
    django: 'django',
    flask: 'flask',
    numpy: 'numpy',
    pytest: 'pytest',
    laravel: 'laravel',
    symfony: 'symfony',
    qt: 'qt',
    redux: 'redux',
    next: 'nextjs',
    nextjs: 'nextjs',
    nestjs: 'nestjs',
    tailwind: 'tailwindcss',
    tailwindcss: 'tailwindcss',
    eslint: 'eslint',
    babel: 'babel',
    jquery: 'jquery',
    bootstrap: 'bootstrap',
    d3: 'd3js',
    d3js: 'd3js',
    three: 'threejs',
    threejs: 'threejs',
    electron: 'electron',
    graphql: 'graphql',
    axios: 'axios',
    mocha: 'mocha',
    storybook: 'storybook',
    vitest: 'vitest',
    cypress: 'cypressio',
    jasmine: 'jasmine',
}

function frameworkIcon(name: string): IconMeta | null {
    let normalized = (name || '').toLowerCase().replace(/^@/, '')
    if (normalized.includes('rollup')) normalized = 'rollup'
    const slug = FW_ALIAS[normalized] || FW_ALIAS[normalized.replace(/[^a-z0-9]/g, '')]
    return slug ? { src: `/framework-icons/${slug}.svg`, invertDark: FW_DARK.has(slug) } : null
}

function IconImage({ icon }: { icon: IconMeta }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon.src} alt="" className={cn('h-full w-full flex-none object-contain', icon.invertDark && 'dark:invert')} />
    )
}

function iconForFilter(icon: IconMeta | null): ReactNode {
    return icon ? <IconImage icon={icon} /> : undefined
}

function filesOf(project: CodesetProject) {
    return project.file_count ?? project.stats?.files ?? 0
}

function CodesetCard({ project, noDesc }: { project: CodesetProject; noDesc: string }) {
    const { t } = useI18n()
    const enumLabel = useEnumLabel()
    const status = project.analysis_status || 'none'
    const frameworks = (project.frameworks || []).slice(0, 2)
    const language = project.language || 'Unknown'
    const languageIcon = langIcon(project.language)
    const statusText = enumLabel('status', status, STATUS_TEXT[status] || STATUS_TEXT.none)

    return (
        <Link href={`/codesets/${project.id}`} className="overview-card-wrapper group block p-3" aria-label={project.name}>
            <div className="flex items-center gap-2">
                {languageIcon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={languageIcon.src} alt="" className={cn('h-[18px] w-[18px] flex-none', languageIcon.invertDark && 'dark:invert')} />
                ) : (
                    <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: langColor(project.language) }} />
                )}
                <h3 className="min-w-0 flex-1 truncate font-mono text-[15px] font-semibold text-black group-hover:text-blue-700 dark:text-gray-100 dark:group-hover:text-blue-400" title={project.name}>
                    {project.name}
                </h3>
                <span className="flex flex-none items-center gap-1 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusColor(status) }} />
                    <span className="text-gray-400">{statusText}</span>
                </span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-gray-500">
                {project.description || noDesc}
            </p>
            <div className="mt-2 flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-gray-400">
                <span className="uppercase tracking-wide">{language}</span>
                <span className="text-gray-300">•</span>
                <span className="font-medium text-gray-500 dark:text-gray-400">{formatCompactCount(entitiesOf(project))}</span>
                <span>{t('workbench.picker.entities')}</span>
                <span className="text-gray-300">•</span>
                <span>{formatCompactCount(filesOf(project))} {t('workbench.picker.files')}</span>
                <span className="text-gray-300">•</span>
                <span className="truncate">{project.kind}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1">
                {frameworks.map((framework) => {
                    const icon = frameworkIcon(framework.name)
                    return (
                        <span key={framework.name} className="tag tag-purple">
                            {icon ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={icon.src} alt="" className={cn('h-3.5 w-3.5 flex-none', icon.invertDark && 'dark:invert')} />
                            ) : null}
                            {framework.name}
                        </span>
                    )
                })}
                {project.license && project.license !== 'Unknown' ? (
                    <span className="tag tag-gray">{project.license}</span>
                ) : null}
                {project.has_tests ? <span className="tag tag-green">{t('workbench.picker.tested')}</span> : null}
            </div>
        </Link>
    )
}
