'use client'

import {
    createElement,
    useMemo,
    useState,
    type Dispatch,
    type HTMLAttributes,
    type SetStateAction,
} from 'react'

import type { FilterRailSection } from '@/components/hf/FilterRail'
import type {
    ParadigmAssetKind,
    ParadigmOrigin,
    ParadigmVisibility,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import type { ParadigmShelfItem } from '../../model'

export type ParadigmSpaceSort = 'updated' | 'links' | 'title'

type BindingFilter = 'bound' | 'unbound'
type CurationFilter = 'edited' | 'auto'
type VersionFilter = 'iterated' | 'initial'

export interface ParadigmSpaceFiltersState {
    filterSections: FilterRailSection[]
    activeFilterCount: number
    clearAll: () => void
    filtered: ParadigmShelfItem[]
    query: string
    setQuery: (value: string) => void
    sort: ParadigmSpaceSort
    setSort: (value: ParadigmSpaceSort) => void
    filtersOpen: boolean
    setFiltersOpen: Dispatch<SetStateAction<boolean>>
}

const ORIGINS: ParadigmOrigin[] = ['system', 'user', 'fusion']
const VISIBILITIES: ParadigmVisibility[] = ['private', 'public']
const BINDINGS: BindingFilter[] = ['bound', 'unbound']
const CURATIONS: CurationFilter[] = ['edited', 'auto']
const VERSIONS: VersionFilter[] = ['iterated', 'initial']

function toggleSet<T extends string>(
    setter: Dispatch<SetStateAction<Set<T>>>,
    value: T,
) {
    setter((current) => {
        const next = new Set(current)
        if (next.has(value)) next.delete(value)
        else next.add(value)
        return next
    })
}

function countMatching(
    items: ParadigmShelfItem[],
    predicate: (item: ParadigmShelfItem) => boolean,
) {
    return items.reduce((count, item) => count + Number(predicate(item)), 0)
}

function updatedDesc(a: ParadigmShelfItem, b: ParadigmShelfItem) {
    return new Date(b.paradigm.updated_at).getTime() - new Date(a.paradigm.updated_at).getTime()
}

export function useParadigmSpaceFilters(
    items: ParadigmShelfItem[],
    kind: ParadigmAssetKind,
): ParadigmSpaceFiltersState {
    const { locale, t } = useI18n()
    const [query, setQuery] = useState('')
    const [sort, setSort] = useState<ParadigmSpaceSort>('updated')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [selectedOrigins, setSelectedOrigins] = useState<Set<ParadigmOrigin>>(new Set())
    const [selectedVisibilities, setSelectedVisibilities] = useState<Set<ParadigmVisibility>>(new Set())
    const [selectedBindings, setSelectedBindings] = useState<Set<BindingFilter>>(new Set())
    const [selectedCurations, setSelectedCurations] = useState<Set<CurationFilter>>(new Set())
    const [selectedVersions, setSelectedVersions] = useState<Set<VersionFilter>>(new Set())
    const [selectedEngines, setSelectedEngines] = useState<Set<string>>(new Set())

    const engineValues = useMemo(() => (
        Array.from(new Set(
            items
                .map((item) => item.paradigm.engine)
                .filter((engine): engine is string => typeof engine === 'string' && engine.trim().length > 0),
        )).sort((a, b) => a.localeCompare(b, locale))
    ), [items, locale])
    const showEngineSection = kind === 'diagram' && engineValues.length >= 2

    const filtered = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase()
        const matches = items.filter((item) => {
            const { paradigm, linkCount, currentVersionNo } = item

            if (normalizedQuery) {
                const searchable = `${paradigm.title} ${paradigm.summary || ''}`.toLowerCase()
                if (!searchable.includes(normalizedQuery)) return false
            }
            if (selectedOrigins.size > 0 && !selectedOrigins.has(paradigm.origin)) return false
            if (selectedVisibilities.size > 0 && !selectedVisibilities.has(paradigm.visibility)) return false
            if (
                selectedBindings.size > 0
                && !(
                    (selectedBindings.has('bound') && linkCount > 0)
                    || (selectedBindings.has('unbound') && linkCount === 0)
                )
            ) return false
            if (
                selectedCurations.size > 0
                && !(
                    (selectedCurations.has('edited') && paradigm.user_edited)
                    || (selectedCurations.has('auto') && !paradigm.user_edited)
                )
            ) return false
            if (
                selectedVersions.size > 0
                && !(
                    (selectedVersions.has('iterated') && currentVersionNo >= 2)
                    || (selectedVersions.has('initial') && currentVersionNo < 2)
                )
            ) return false
            if (
                showEngineSection
                && selectedEngines.size > 0
                && (!paradigm.engine || !selectedEngines.has(paradigm.engine))
            ) return false
            return true
        })

        return [...matches].sort((a, b) => {
            switch (sort) {
                case 'links':
                    return b.linkCount - a.linkCount || updatedDesc(a, b)
                case 'title':
                    return a.paradigm.title.localeCompare(b.paradigm.title, locale)
                case 'updated':
                default:
                    return updatedDesc(a, b)
            }
        })
    }, [
        items,
        locale,
        query,
        selectedBindings,
        selectedCurations,
        selectedEngines,
        selectedOrigins,
        selectedVersions,
        selectedVisibilities,
        showEngineSection,
        sort,
    ])

    const filterSections = useMemo<FilterRailSection[]>(() => {
        const sections: FilterRailSection[] = [
            {
                id: 'origin',
                title: t('paradigms.filters.sectionOrigin'),
                items: ORIGINS.map((origin) => ({
                    id: origin,
                    label: t(`paradigms.origin.${origin}`),
                    selected: selectedOrigins.has(origin),
                    onToggle: () => toggleSet(setSelectedOrigins, origin),
                    count: countMatching(items, (item) => item.paradigm.origin === origin),
                    icon: createElement('span', {
                        className: 'cs-paradigm-dot',
                        'data-origin': origin,
                    } as HTMLAttributes<HTMLSpanElement> & { 'data-origin': ParadigmOrigin }),
                })),
            },
            {
                id: 'visibility',
                title: t('paradigms.filters.sectionVisibility'),
                items: VISIBILITIES.map((visibility) => ({
                    id: visibility,
                    label: t(`paradigms.filters.${visibility}`),
                    selected: selectedVisibilities.has(visibility),
                    onToggle: () => toggleSet(setSelectedVisibilities, visibility),
                    count: countMatching(items, (item) => item.paradigm.visibility === visibility),
                })),
            },
            {
                id: 'binding',
                title: t('paradigms.filters.sectionBinding'),
                items: BINDINGS.map((binding) => ({
                    id: binding,
                    label: t(`paradigms.filters.${binding}`),
                    selected: selectedBindings.has(binding),
                    onToggle: () => toggleSet(setSelectedBindings, binding),
                    count: countMatching(
                        items,
                        (item) => binding === 'bound' ? item.linkCount > 0 : item.linkCount === 0,
                    ),
                })),
            },
            {
                id: 'curation',
                title: t('paradigms.filters.sectionCuration'),
                items: CURATIONS.map((curation) => ({
                    id: curation,
                    label: t(`paradigms.filters.${curation}`),
                    selected: selectedCurations.has(curation),
                    onToggle: () => toggleSet(setSelectedCurations, curation),
                    count: countMatching(
                        items,
                        (item) => curation === 'edited' ? item.paradigm.user_edited : !item.paradigm.user_edited,
                    ),
                })),
            },
            {
                id: 'version',
                title: t('paradigms.filters.sectionVersion'),
                items: VERSIONS.map((version) => ({
                    id: version,
                    label: t(`paradigms.filters.${version}`),
                    selected: selectedVersions.has(version),
                    onToggle: () => toggleSet(setSelectedVersions, version),
                    count: countMatching(
                        items,
                        (item) => version === 'iterated' ? item.currentVersionNo >= 2 : item.currentVersionNo < 2,
                    ),
                })),
            },
        ]

        if (showEngineSection) {
            sections.push({
                id: 'engine',
                title: t('paradigms.filters.sectionEngine'),
                items: engineValues.map((engine) => ({
                    id: engine,
                    label: engine,
                    selected: selectedEngines.has(engine),
                    onToggle: () => toggleSet(setSelectedEngines, engine),
                    count: countMatching(items, (item) => item.paradigm.engine === engine),
                })),
            })
        }

        return sections
    }, [
        engineValues,
        items,
        selectedBindings,
        selectedCurations,
        selectedEngines,
        selectedOrigins,
        selectedVersions,
        selectedVisibilities,
        showEngineSection,
        t,
    ])

    const activeFilterCount =
        selectedOrigins.size
        + selectedVisibilities.size
        + selectedBindings.size
        + selectedCurations.size
        + selectedVersions.size
        + (showEngineSection ? selectedEngines.size : 0)

    const clearAll = () => {
        setSelectedOrigins(new Set())
        setSelectedVisibilities(new Set())
        setSelectedBindings(new Set())
        setSelectedCurations(new Set())
        setSelectedVersions(new Set())
        setSelectedEngines(new Set())
    }

    return {
        filterSections,
        activeFilterCount,
        clearAll,
        filtered,
        query,
        setQuery,
        sort,
        setSort,
        filtersOpen,
        setFiltersOpen,
    }
}
