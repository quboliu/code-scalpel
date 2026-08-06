import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import DiagramSetsPage from '@/modules/diagram-sets/pages/list-page'

const mocks = vi.hoisted(() => ({
    refetch: vi.fn(),
    push: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push }),
}))

vi.mock('@tanstack/react-query', () => ({
    useQuery: () => ({ data: { items: [] }, isLoading: false }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ locale: 'en', t: (key: string) => key }),
}))

vi.mock('@/lib/api', () => ({
    api: { space: { listMyFiles: vi.fn() } },
}))

vi.mock('@/components/draw/hooks/useDiagramSets', () => ({
    useDiagramSets: () => ({
        items: [],
        total: 0,
        loading: false,
        error: 'network down',
        refetch: mocks.refetch,
    }),
}))

vi.mock('@/components/hf/FilterRail', () => ({ FilterRail: () => null }))
vi.mock('@/modules/diagram-sets/components/DiagramDetailDrawer', () => ({ DiagramDetailDrawer: () => null }))
vi.mock('@/modules/diagram-sets/pages/_components/DiagramSetsToolbar', () => ({ DiagramSetsToolbar: () => null }))
vi.mock('@/modules/diagram-sets/pages/_components/DiagramSetsFilterChips', () => ({ DiagramSetsFilterChips: () => null }))
vi.mock('@/modules/diagram-sets/pages/_components/DiagramMasonryGrid', () => ({
    DiagramSkeletonMasonry: () => null,
    DiagramMasonry: () => null,
}))
vi.mock('@/modules/diagram-sets/pages/_components/SpaceDiagramSection', () => ({ SpaceDiagramSection: () => null }))
vi.mock('@/modules/diagram-sets/pages/_components/DiagramSetsEmptyState', () => ({ EmptyMine: () => null }))
vi.mock('@/modules/diagram-sets/pages/_components/use-diagram-sets-query', () => ({
    useDiagramSetsQuery: () => ({
        q: '',
        setQ: vi.fn(),
        engine: '',
        setEngine: vi.fn(),
        sourceKind: '',
        setSourceKind: vi.fn(),
        selectedTags: [],
        setSelectedTags: vi.fn(),
        toggleTag: vi.fn(),
    }),
}))
vi.mock('@/modules/diagram-sets/pages/_components/use-diagram-sets-filters', () => ({
    useDiagramSetsFacets: () => ({
        sortedItems: [],
        activeFilterCount: 0,
        filterSections: [],
        clearAllFilters: vi.fn(),
        filtersOpen: false,
    }),
}))

describe('/diagram-sets error state', () => {
    beforeEach(() => {
        mocks.refetch.mockReset()
        mocks.push.mockReset()
    })

    it('shows the shared alert and retries the real diagram query', () => {
        render(<DiagramSetsPage />)

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('diagrams.backendError')
        expect(alert.textContent).toContain('network down')

        fireEvent.click(screen.getByRole('button', { name: 'diagrams.retry' }))
        expect(mocks.refetch).toHaveBeenCalledTimes(1)
    })
})
