'use client'

import type { ReactNode } from 'react'
import { VIS_LABEL } from './diagram-sets-model'
import type { DiagramSetsFiltersState } from './use-diagram-sets-filters'

export function DiagramSetsFilterChips({ zh, filters }: { zh: boolean; filters: DiagramSetsFiltersState }) {
    const {
        engine, setEngine,
        sourceKind, setSourceKind,
        sourceKindLabel,
        visibility, setVisibility,
        selectedTags, toggleTag,
        selectedFilterCount,
        clearAllFilters,
    } = filters

    if (selectedFilterCount === 0) return null

    return (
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
