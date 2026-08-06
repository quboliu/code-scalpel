import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type {
    Paradigm,
    ParadigmOrigin,
    ParadigmVisibility,
} from '@/lib/api'
import type { ParadigmShelfItem } from '@/modules/paradigms/model'
import { useParadigmSpaceFilters } from '@/modules/paradigms/pages/_components/use-paradigm-space-filters'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => key,
    }),
}))

type FixtureOptions = {
    id: string
    title: string
    summary?: string
    origin: ParadigmOrigin
    visibility: ParadigmVisibility
    linkCount: number
    userEdited: boolean
    version: number
    engine: string | null
    updatedAt: string
}

function fixture({
    id,
    title,
    summary = '',
    origin,
    visibility,
    linkCount,
    userEdited,
    version,
    engine,
    updatedAt,
}: FixtureOptions): ParadigmShelfItem {
    const paradigm: Paradigm = {
        id,
        owner_id: 'owner-id',
        visibility,
        target_kind: 'diagram',
        origin,
        title,
        summary,
        body_markdown: '',
        engine,
        applicability: '',
        user_edited: userEdited,
        forked_from: null,
        published_version_id: null,
        source_meta: {},
        created_at: '2026-07-01T00:00:00Z',
        updated_at: updatedAt,
    }

    return {
        paradigm,
        linkCount,
        currentVersionNo: version,
    }
}

const items: ParadigmShelfItem[] = [
    fixture({
        id: 'a',
        title: 'Zulu Pattern',
        summary: 'Reusable alpha summary',
        origin: 'system',
        visibility: 'private',
        linkCount: 3,
        userEdited: true,
        version: 2,
        engine: 'Mermaid',
        updatedAt: '2026-07-05T00:00:00Z',
    }),
    fixture({
        id: 'b',
        title: 'Alpha Pattern',
        origin: 'user',
        visibility: 'public',
        linkCount: 0,
        userEdited: false,
        version: 1,
        engine: 'D2',
        updatedAt: '2026-07-04T00:00:00Z',
    }),
    fixture({
        id: 'c',
        title: 'Beta Pattern',
        origin: 'fusion',
        visibility: 'private',
        linkCount: 7,
        userEdited: false,
        version: 1,
        engine: 'Mermaid',
        updatedAt: '2026-07-03T00:00:00Z',
    }),
    fixture({
        id: 'd',
        title: 'Delta Pattern',
        origin: 'system',
        visibility: 'public',
        linkCount: 0,
        userEdited: true,
        version: 3,
        engine: null,
        updatedAt: '2026-07-02T00:00:00Z',
    }),
]

function section(result: ReturnType<typeof renderFilters>['result'], id: string) {
    const found = result.current.filterSections.find((candidate) => candidate.id === id)
    if (!found) throw new Error(`Missing filter section: ${id}`)
    return found
}

function facet(result: ReturnType<typeof renderFilters>['result'], sectionId: string, facetId: string) {
    const found = section(result, sectionId).items.find((candidate) => candidate.id === facetId)
    if (!found) throw new Error(`Missing filter facet: ${sectionId}.${facetId}`)
    return found
}

function renderFilters(kind: 'codeset' | 'document' | 'diagram' = 'diagram') {
    return renderHook(() => useParadigmSpaceFilters(items, kind))
}

function filteredIds(result: ReturnType<typeof renderFilters>['result']) {
    return result.current.filtered.map((item) => item.paradigm.id)
}

describe('useParadigmSpaceFilters', () => {
    it.each([
        ['origin', 'user', ['b'], 1],
        ['visibility', 'public', ['b', 'd'], 2],
        ['binding', 'bound', ['a', 'c'], 2],
        ['curation', 'edited', ['a', 'd'], 2],
        ['version', 'iterated', ['a', 'd'], 2],
        ['engine', 'D2', ['b'], 1],
    ] as const)('filters the %s section and reports full-list counts', (sectionId, facetId, expected, count) => {
        const { result } = renderFilters()

        expect(facet(result, sectionId, facetId).count).toBe(count)
        act(() => facet(result, sectionId, facetId).onToggle())

        expect(filteredIds(result)).toEqual(expected)
        expect(result.current.activeFilterCount).toBe(1)
    })

    it('uses OR within one section and AND between sections', () => {
        const { result } = renderFilters()

        act(() => {
            facet(result, 'origin', 'system').onToggle()
            facet(result, 'origin', 'fusion').onToggle()
        })
        expect(filteredIds(result)).toEqual(['a', 'c', 'd'])

        act(() => facet(result, 'visibility', 'public').onToggle())
        expect(filteredIds(result)).toEqual(['d'])
        expect(facet(result, 'visibility', 'public').count).toBe(2)
        expect(result.current.activeFilterCount).toBe(3)
    })

    it('searches title and summary case-insensitively', () => {
        const { result } = renderFilters()

        act(() => result.current.setQuery('  aLpHa  '))

        expect(filteredIds(result)).toEqual(['a', 'b'])
    })

    it('sorts by update time, link count with update tie-break, and localized title', () => {
        const { result } = renderFilters()

        expect(filteredIds(result)).toEqual(['a', 'b', 'c', 'd'])

        act(() => result.current.setSort('links'))
        expect(filteredIds(result)).toEqual(['c', 'a', 'b', 'd'])

        act(() => result.current.setSort('title'))
        expect(filteredIds(result)).toEqual(['b', 'c', 'd', 'a'])
    })

    it('clears every selected facet and resets the active count', () => {
        const { result } = renderFilters()

        act(() => {
            facet(result, 'origin', 'system').onToggle()
            facet(result, 'visibility', 'public').onToggle()
            facet(result, 'binding', 'unbound').onToggle()
        })
        expect(result.current.activeFilterCount).toBe(3)

        act(() => result.current.clearAll())

        expect(result.current.activeFilterCount).toBe(0)
        expect(result.current.filterSections.flatMap((candidate) => candidate.items).every((item) => !item.selected)).toBe(true)
        expect(filteredIds(result)).toEqual(['a', 'b', 'c', 'd'])
    })

    it('shows engine only for diagram spaces with at least two unique non-empty engines', () => {
        const codeset = renderHook(() => useParadigmSpaceFilters(items, 'codeset'))
        const oneDiagramEngine = renderHook(() => useParadigmSpaceFilters(
            items.filter((item) => item.paradigm.engine !== 'D2'),
            'diagram',
        ))
        const twoDiagramEngines = renderFilters('diagram')

        expect(codeset.result.current.filterSections.some((candidate) => candidate.id === 'engine')).toBe(false)
        expect(oneDiagramEngine.result.current.filterSections.some((candidate) => candidate.id === 'engine')).toBe(false)
        expect(section(twoDiagramEngines.result, 'engine').items.map((item) => [item.id, item.count])).toEqual([
            ['D2', 1],
            ['Mermaid', 2],
        ])
    })

    it('declares facet sections per kind: diagram puts engine first; codeset/document keep the fixed five', () => {
        const diagram = renderFilters('diagram')
        expect(diagram.result.current.filterSections.map((candidate) => candidate.id)).toEqual([
            'engine', 'origin', 'visibility', 'binding', 'curation', 'version',
        ])

        for (const kind of ['codeset', 'document'] as const) {
            const { result } = renderHook(() => useParadigmSpaceFilters(items, kind))
            expect(result.current.filterSections.map((candidate) => candidate.id)).toEqual([
                'origin', 'visibility', 'binding', 'curation', 'version',
            ])
        }
    })

    it('gives engine facets a stable non-text icon from ENGINE_META colors, with a neutral fallback', () => {
        const diagram = renderFilters('diagram')
        const mermaidIcon = facet(diagram.result, 'engine', 'Mermaid').icon as unknown as { props: Record<string, unknown> }
        expect(mermaidIcon.props['data-engine-icon']).toBe('Mermaid')
        expect(String(mermaidIcon.props.className)).toContain('bg-purple-500')

        const unknownEngines = [
            fixture({
                id: 'x',
                title: 'X Pattern',
                origin: 'user',
                visibility: 'private',
                linkCount: 0,
                userEdited: false,
                version: 1,
                engine: 'drawio',
                updatedAt: '2026-07-05T00:00:00Z',
            }),
            fixture({
                id: 'y',
                title: 'Y Pattern',
                origin: 'user',
                visibility: 'private',
                linkCount: 0,
                userEdited: false,
                version: 1,
                engine: 'mermaid',
                updatedAt: '2026-07-04T00:00:00Z',
            }),
        ]
        const { result } = renderHook(() => useParadigmSpaceFilters(unknownEngines, 'diagram'))
        const fallbackIcon = facet(result, 'engine', 'drawio').icon as unknown as { props: Record<string, unknown> }
        expect(String(fallbackIcon.props.className)).toContain('bg-gray-300')
    })
})
