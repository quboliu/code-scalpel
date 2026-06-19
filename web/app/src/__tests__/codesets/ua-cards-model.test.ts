import { describe, expect, it } from 'vitest'

import { buildUaCardsModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type { MapGeoJSON } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi'

describe('buildUaCardsModel', () => {
    it('projects packages, files, symbols, and relations into a React Flow cards model', async () => {
        const data: MapGeoJSON = {
            type: 'FeatureCollection',
            properties: {
                project: {
                    name: 'Cards Meta Fixture',
                    description: 'Project metadata from UA graph.',
                    languages: ['TypeScript', 'Go', 'TypeScript', '  '],
                    frameworks: ['Next.js', 'Gin'],
                    analyzedAt: '2026-06-19T12:00:00.000Z',
                    gitCommitHash: 'abc123',
                },
            },
            features: [
                feature('district:pkg/rag', 'Polygon', [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], {
                    kind: 'district',
                    packageId: 'pkg/rag',
                    islandId: 'pkg/rag#0',
                    islandCount: 1,
                    fileCount: 2,
                    spread: 0.2,
                    color: '#d4a574',
                }),
                feature('building:a', 'Polygon', [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]], {
                    kind: 'building',
                    fileId: 'pkg/rag/context.go',
                    packageId: 'pkg/rag',
                    name: 'context.go',
                    color: '#4a7c9b',
                }),
                feature('building:b', 'Polygon', [[[3, 1], [4, 1], [4, 2], [3, 2], [3, 1]]], {
                    kind: 'building',
                    fileId: 'pkg/rag/new_context.go',
                    packageId: 'pkg/rag',
                    name: 'new_context.go',
                    color: '#4a7c9b',
                }),
                feature('symbol:a', 'Point', [1.5, 1.5], {
                    kind: 'symbol',
                    symbolId: 'sym:ContextAssembler',
                    fileId: 'pkg/rag/context.go',
                    name: 'ContextAssembler',
                    symbolKind: 'Struct',
                    loc: 12,
                    degree: 8,
                }),
                feature('symbol:b', 'Point', [3.5, 1.5], {
                    kind: 'symbol',
                    symbolId: 'sym:NewContextAssembler',
                    fileId: 'pkg/rag/new_context.go',
                    name: 'NewContextAssembler',
                    symbolKind: 'Function',
                    loc: 4,
                    degree: 7,
                }),
                feature('rel:a', 'LineString', [[1.5, 1.5], [3.5, 1.5]], {
                    kind: 'relEdge',
                    source: 'sym:ContextAssembler',
                    target: 'sym:NewContextAssembler',
                    relType: 'CALLS',
                    scope: 'cross',
                    segmentIds: ['s1'],
                }),
            ],
        }

        const model = await buildUaCardsModel(data)

        expect(model.stats.packages).toBe(1)
        expect(model.stats.files).toBe(2)
        expect(model.stats.symbols).toBe(2)
        expect(model.project).toEqual({
            name: 'Cards Meta Fixture',
            description: 'Project metadata from UA graph.',
            languages: ['TypeScript', 'Go'],
            frameworks: ['Next.js', 'Gin'],
            analyzedAt: '2026-06-19T12:00:00.000Z',
            gitCommitHash: 'abc123',
        })
        expect(model.issues).toEqual([])
        expect(model.nodes.some((node) => node.id === 'layer:Shared Packages')).toBe(true)
        expect(model.packageOverviewByLayer.get('Shared Packages')?.nodes.some((node) => node.id === 'pkg:pkg/rag')).toBe(true)
        expect(model.nodes.some((node) => node.id === 'file:pkg/rag/context.go')).toBe(false)

        const detail = model.detailByPackage.get('pkg/rag')
        expect(detail?.nodes.some((node) => node.id === 'file:pkg/rag/context.go')).toBe(true)
        expect(detail?.nodes.some((node) => node.id === 'sym:sym:ContextAssembler')).toBe(true)

        const relation = model.relations.find((rel) => rel.relType === 'CALLS')
        expect(relation).toMatchObject({
            sourceNodeId: 'sym:sym:ContextAssembler',
            targetNodeId: 'sym:sym:NewContextAssembler',
            aggregated: false,
        })
        expect(model.neighborsByNode.get('sym:sym:ContextAssembler')?.has('sym:sym:NewContextAssembler')).toBe(true)
    })

    it('records dropped relation diagnostics when a relEdge references missing symbols', async () => {
        const data: MapGeoJSON = {
            type: 'FeatureCollection',
            features: [
                feature('district:pkg/rag', 'Polygon', [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], {
                    kind: 'district',
                    packageId: 'pkg/rag',
                    islandCount: 1,
                    fileCount: 1,
                    spread: 0.1,
                    color: '#d4a574',
                }),
                feature('building:a', 'Polygon', [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]], {
                    kind: 'building',
                    fileId: 'pkg/rag/context.go',
                    packageId: 'pkg/rag',
                    name: 'context.go',
                    color: '#4a7c9b',
                }),
                feature('symbol:a', 'Point', [1.5, 1.5], {
                    kind: 'symbol',
                    symbolId: 'sym:ContextAssembler',
                    fileId: 'pkg/rag/context.go',
                    name: 'ContextAssembler',
                    symbolKind: 'Struct',
                    loc: 12,
                    degree: 8,
                }),
                feature('rel:missing', 'LineString', [[1.5, 1.5], [3.5, 1.5]], {
                    kind: 'relEdge',
                    source: 'sym:ContextAssembler',
                    target: 'sym:MissingTarget',
                    relType: 'CALLS',
                    scope: 'cross',
                }),
            ],
        }

        const model = await buildUaCardsModel(data)

        expect(model.project).toBeNull()
        expect(model.relations).toHaveLength(0)
        expect(model.issues).toContainEqual({
            level: 'dropped',
            category: 'invalid-reference',
            message: 'relEdge "rel:missing" references missing target "sym:MissingTarget"; relation was dropped.',
        })
    })

    it('adds layer portal nodes for cross-layer package relations', async () => {
        const data: MapGeoJSON = {
            type: 'FeatureCollection',
            features: [
                feature('district:pkg/rag', 'Polygon', [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], {
                    kind: 'district',
                    packageId: 'pkg/rag',
                    islandCount: 1,
                    fileCount: 1,
                    spread: 0.2,
                    color: '#d4a574',
                }),
                feature('district:web/app', 'Polygon', [[[20, 0], [30, 0], [30, 10], [20, 10], [20, 0]]], {
                    kind: 'district',
                    packageId: 'web/app',
                    islandCount: 1,
                    fileCount: 1,
                    spread: 0.1,
                    color: '#4a7c9b',
                }),
                feature('building:rag', 'Polygon', [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]], {
                    kind: 'building',
                    fileId: 'pkg/rag/context.go',
                    packageId: 'pkg/rag',
                    name: 'context.go',
                    color: '#d4a574',
                }),
                feature('building:web', 'Polygon', [[[21, 1], [22, 1], [22, 2], [21, 2], [21, 1]]], {
                    kind: 'building',
                    fileId: 'web/app/page.tsx',
                    packageId: 'web/app',
                    name: 'page.tsx',
                    color: '#4a7c9b',
                }),
                feature('symbol:rag', 'Point', [1.5, 1.5], {
                    kind: 'symbol',
                    symbolId: 'sym:ContextAssembler',
                    fileId: 'pkg/rag/context.go',
                    name: 'ContextAssembler',
                    symbolKind: 'Struct',
                    loc: 12,
                    degree: 8,
                }),
                feature('symbol:web', 'Point', [21.5, 1.5], {
                    kind: 'symbol',
                    symbolId: 'sym:CardsGraphView',
                    fileId: 'web/app/page.tsx',
                    name: 'CardsGraphView',
                    symbolKind: 'Function',
                    loc: 21,
                    degree: 6,
                }),
                feature('rel:cross-layer', 'LineString', [[1.5, 1.5], [21.5, 1.5]], {
                    kind: 'relEdge',
                    source: 'sym:ContextAssembler',
                    target: 'sym:CardsGraphView',
                    relType: 'CALLS',
                    scope: 'cross',
                }),
            ],
        }

        const model = await buildUaCardsModel(data)
        const sharedLayer = model.packageOverviewByLayer.get('Shared Packages')

        expect(sharedLayer?.nodes).toEqual(expect.arrayContaining([
            expect.objectContaining({
                id: 'portal:layer:Web App',
                type: 'portal-card',
                data: expect.objectContaining({
                    kind: 'portal',
                    targetLayerId: 'Web App',
                    connectionCount: 1,
                }),
            }),
        ]))
        expect(sharedLayer?.edges).toEqual(expect.arrayContaining([
            expect.objectContaining({
                source: 'pkg:pkg/rag',
                target: 'portal:layer:Web App',
                label: '1',
                data: expect.objectContaining({
                    scope: 'cross-layer',
                    relType: 'CALLS',
                }),
            }),
        ]))
    })
})

function feature(id: string, type: string, coordinates: unknown, properties: Record<string, unknown>) {
    return {
        type: 'Feature',
        id,
        geometry: { type, coordinates },
        properties,
    } as GeoJSON.Feature
}
