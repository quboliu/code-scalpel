'use client'

import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { FilterRailSection } from '@/components/hf/FilterRail'
import { useI18n } from '@/lib/i18n'
import { langColor } from '@/lib/lang-color'
import { langIcon } from '@/lib/lang-icon'
import { useEnumLabel } from '@/lib/useEnumLabel'
import { cn } from '@/lib/utils'
import {
    PROP_TEXT,
    SOURCE_TEXT,
    STATUS_ORDER,
    STATUS_TEXT,
    VIS_TEXT,
    countFacet,
    entitiesOf,
    formatCompactCount,
    languageValues,
    propValues,
    statusColor,
    type CodesetProject,
    type SortKey,
} from './codeset-model'
import { frameworkIcon, iconForFilter } from './codeset-icons'

export interface CodesetFilterChip {
    key: string
    label: ReactNode
    onRemove: () => void
}

export interface CodesetFiltersState {
    query: string
    setQuery: (value: string) => void
    sort: SortKey
    setSort: (value: SortKey) => void
    filtersOpen: boolean
    setFiltersOpen: Dispatch<SetStateAction<boolean>>
    filterSections: FilterRailSection[]
    filtered: CodesetProject[]
    activeFilterCount: number
    hasProjects: boolean
    clearAll: () => void
    chips: CodesetFilterChip[]
    picker: (key: string, vars?: Record<string, string | number>) => string
}

export function useCodesetFilters(projects: CodesetProject[]): CodesetFiltersState {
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

    const chips: CodesetFilterChip[] = [
        ...Array.from(selectedKinds).map((v) => ({
            key: `k-${v}`,
            onRemove: () => toggleSet(setSelectedKinds, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('kind', 'Type')}:</span>
                    {v}
                </>
            ),
        })),
        ...Array.from(selectedFrameworks).map((v) => ({
            key: `f-${v}`,
            onRemove: () => toggleSet(setSelectedFrameworks, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('framework', 'Libraries')}:</span>
                    {v}
                </>
            ),
        })),
        ...Array.from(selectedLangs).map((v) => ({
            key: `l-${v}`,
            onRemove: () => toggleSet(setSelectedLangs, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('language', 'Languages')}:</span>
                    {v}
                </>
            ),
        })),
        ...Array.from(selectedStatus).map((v) => ({
            key: `st-${v}`,
            onRemove: () => toggleSet(setSelectedStatus, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('status', 'Analysis')}:</span>
                    {statusLabel(v)}
                </>
            ),
        })),
        ...Array.from(selectedLicenses).map((v) => ({
            key: `li-${v}`,
            onRemove: () => toggleSet(setSelectedLicenses, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('license', 'License')}:</span>
                    {v}
                </>
            ),
        })),
        ...Array.from(selectedProps).map((v) => ({
            key: `pr-${v}`,
            onRemove: () => toggleSet(setSelectedProps, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('props', 'Properties')}:</span>
                    {propLabel(v)}
                </>
            ),
        })),
        ...Array.from(selectedSource).map((v) => ({
            key: `s-${v}`,
            onRemove: () => toggleSet(setSelectedSource, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('source', 'Source')}:</span>
                    {sourceLabel(v)}
                </>
            ),
        })),
        ...Array.from(selectedVis).map((v) => ({
            key: `v-${v}`,
            onRemove: () => toggleSet(setSelectedVis, v),
            label: (
                <>
                    <span className="text-gray-400">{facetTitle('visibility', 'Visibility')}:</span>
                    {visibilityLabel(v)}
                </>
            ),
        })),
        ...(sizeActive
            ? [
                  {
                      key: 'size',
                      onRemove: () => setSizeRange([sizeMin, sizeMax]),
                      label: (
                          <>
                              <span className="text-gray-400">{picker('size')}:</span>
                              {formatCompactCount(sizeRange[0])}–{formatCompactCount(sizeRange[1])}
                          </>
                      ),
                  },
              ]
            : []),
    ]

    return {
        query,
        setQuery,
        sort,
        setSort,
        filtersOpen,
        setFiltersOpen,
        filterSections,
        filtered,
        activeFilterCount,
        hasProjects,
        clearAll,
        chips,
        picker,
    }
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
