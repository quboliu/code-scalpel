import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CodesetFiltersState } from './use-codeset-filters'

export function CodesetFilterChips({ filters, removeLabel, clearAllLabel }: {
    filters: CodesetFiltersState
    removeLabel: string
    clearAllLabel: string
}) {
    if (filters.activeFilterCount === 0) return null

    return (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {filters.chips.map((chip) => (
                <FilterChip key={chip.key} onRemove={chip.onRemove} removeLabel={removeLabel}>
                    {chip.label}
                </FilterChip>
            ))}
            <button type="button" onClick={filters.clearAll} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                {clearAllLabel}
            </button>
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
