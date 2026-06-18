import { describe, expect, it } from 'vitest'

import { buildUaCardsModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type { MapGeoJSON } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi'

describe('buildUaCardsModel', () => {
    it('projects packages, files, symbols, and relations into a React Flow cards model', async () => {
        const data: MapGeoJSON = {
            type: 'FeatureCollection',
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

        expect(model.relations).toHaveLength(0)
        expect(model.issues).toContainEqual({
            level: 'dropped',
            category: 'invalid-reference',
            message: 'relEdge "rel:missing" references missing target "sym:MissingTarget"; relation was dropped.',
        })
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
