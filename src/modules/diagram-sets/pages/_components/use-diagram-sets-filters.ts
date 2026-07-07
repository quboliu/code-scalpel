'use client'

import { useMemo, useState } from 'react'
import type { DiagramSetRow } from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
import type { FilterRailSection } from '@/components/hf/FilterRail'
import { TAG_NOISE, VIS_LABEL, engineDot, engineLabel, sourceKindLabel, type DiagramSort } from './diagram-sets-model'
import type { DiagramSetsQueryState } from './use-diagram-sets-query'

export interface DiagramSetsFiltersState extends DiagramSetsQueryState {
    visibility: string
    setVisibility: (value: string | ((current: string) => string)) => void
    sort: DiagramSort
    setSort: (value: DiagramSort) => void
    filtersOpen: boolean
    setFiltersOpen: (value: boolean | ((current: boolean) => boolean)) => void
    sortedItems: DiagramSetRow[]
    clearAllFilters: () => void
    sourceKindLabel: (value: string) => string
    selectedFilterCount: number
    activeFilterCount: number
    sortOptions: { value: DiagramSort; label: string }[]
    filterSections: FilterRailSection[]
}

/**
 * Derives facets / sorting / visibility filtering over the already-fetched
 * `items` (server already applied query.q / engine / sourceKind / tags).
 */
export function useDiagramSetsFacets(
    items: DiagramSetRow[],
    query: DiagramSetsQueryState,
    zh: boolean,
): DiagramSetsFiltersState {
    const { q, setQ, engine, setEngine, sourceKind, setSourceKind, selectedTags, setSelectedTags, toggleTag } = query

    const [visibility, setVisibility] = useState<string>('')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [sort, setSort] = useState<DiagramSort>('recent')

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

    const sortedItems = useMemo(() => {
        const base = visibility ? items.filter((item) => item.visibility === visibility) : items
        return [...base].sort((a, b) => {
            if (sort === 'name') return a.name.localeCompare(b.name, zh ? 'zh' : 'en')
            if (sort === 'created') return (b.created_at || '').localeCompare(a.created_at || '')
            return (b.updated_at || '').localeCompare(a.updated_at || '')
        })
    }, [items, sort, visibility, zh])

    const clearAllFilters = () => {
        setQ('')
        setEngine('')
        setSourceKind('')
        setVisibility('')
        setSelectedTags([])
    }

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

    return {
        ...query,
        visibility, setVisibility,
        sort, setSort,
        filtersOpen, setFiltersOpen,
        sortedItems,
        clearAllFilters,
        sourceKindLabel,
        selectedFilterCount,
        activeFilterCount,
        sortOptions,
        filterSections,
    }
}
