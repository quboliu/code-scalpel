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
        expect(model.nodes.some((node) => node.id === 'layer:Pkg')).toBe(true)
        expect(model.packageOverviewByLayer.get('Pkg')?.nodes.some((node) => node.id === 'pkg:pkg/rag')).toBe(true)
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
        const sharedLayer = model.packageOverviewByLayer.get('Pkg')

        expect(sharedLayer?.nodes).toEqual(expect.arrayContaining([
            expect.objectContaining({
                id: 'portal:layer:Web',
                type: 'portal-card',
                data: expect.objectContaining({
                    kind: 'portal',
                    targetLayerId: 'Web',
                    connectionCount: 1,
                }),
            }),
        ]))
        expect(sharedLayer?.edges).toEqual(expect.arrayContaining([
            expect.objectContaining({
                source: 'pkg:pkg/rag',
                target: 'portal:layer:Web',
                label: '1',
                data: expect.objectContaining({
                    scope: 'cross-layer',
                    relType: 'CALLS',
                }),
            }),
        ]))
    })

    it('renders all symbols in a low-degree package when per-package budget is applied', async () => {
        // pkg/high has 3 high-degree symbols; pkg/low has 3 low-degree symbols.
        // With the old global top-N approach, low-degree symbols could be squeezed out.
        // With per-package budget, each package independently gets up to 128 symbols rendered.
        const data: MapGeoJSON = {
            type: 'FeatureCollection',
            features: [
                feature('district:pkg/high', 'Polygon', [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], {
                    kind: 'district', packageId: 'pkg/high', islandCount: 1, fileCount: 1, spread: 0.1, color: '#d4a574',
                }),
                feature('district:pkg/low', 'Polygon', [[[20, 0], [30, 0], [30, 10], [20, 10], [20, 0]]], {
                    kind: 'district', packageId: 'pkg/low', islandCount: 1, fileCount: 1, spread: 0.1, color: '#4a7c9b',
                }),
                feature('building:high', 'Polygon', [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]], {
                    kind: 'building', fileId: 'pkg/high/high.go', packageId: 'pkg/high', name: 'high.go', color: '#d4a574',
                }),
                feature('building:low', 'Polygon', [[[21, 1], [22, 1], [22, 2], [21, 2], [21, 1]]], {
                    kind: 'building', fileId: 'pkg/low/low.go', packageId: 'pkg/low', name: 'low.go', color: '#4a7c9b',
                }),
                // High-degree symbols in pkg/high
                feature('symbol:h1', 'Point', [1.5, 1.5], { kind: 'symbol', symbolId: 'sym:H1', fileId: 'pkg/high/high.go', name: 'H1', symbolKind: 'Function', loc: 10, degree: 100 }),
                feature('symbol:h2', 'Point', [1.5, 1.5], { kind: 'symbol', symbolId: 'sym:H2', fileId: 'pkg/high/high.go', name: 'H2', symbolKind: 'Function', loc: 8, degree: 90 }),
                feature('symbol:h3', 'Point', [1.5, 1.5], { kind: 'symbol', symbolId: 'sym:H3', fileId: 'pkg/high/high.go', name: 'H3', symbolKind: 'Function', loc: 6, degree: 80 }),
                // Low-degree symbols in pkg/low
                feature('symbol:l1', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:L1', fileId: 'pkg/low/low.go', name: 'L1', symbolKind: 'Function', loc: 5, degree: 1 }),
                feature('symbol:l2', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:L2', fileId: 'pkg/low/low.go', name: 'L2', symbolKind: 'Function', loc: 3, degree: 0 }),
                feature('symbol:l3', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:L3', fileId: 'pkg/low/low.go', name: 'L3', symbolKind: 'Function', loc: 2, degree: 0 }),
            ],
        }

        const model = await buildUaCardsModel(data)

        // All 3 low-degree symbols must be rendered in the pkg/low detail slice
        const lowDetail = model.detailByPackage.get('pkg/low')
        expect(lowDetail?.nodes.some((n) => n.id === 'sym:sym:L1')).toBe(true)
        expect(lowDetail?.nodes.some((n) => n.id === 'sym:sym:L2')).toBe(true)
        expect(lowDetail?.nodes.some((n) => n.id === 'sym:sym:L3')).toBe(true)

        // High-degree symbols must also be rendered in pkg/high detail slice
        const highDetail = model.detailByPackage.get('pkg/high')
        expect(highDetail?.nodes.some((n) => n.id === 'sym:sym:H1')).toBe(true)
        expect(highDetail?.nodes.some((n) => n.id === 'sym:sym:H2')).toBe(true)
        expect(highDetail?.nodes.some((n) => n.id === 'sym:sym:H3')).toBe(true)
    })

    it('caps rendered symbols to SYMBOLS_PER_PACKAGE_RENDER_LIMIT=128 when a package has more than 128 symbols', async () => {
        // Build a package with 130 symbols. Per-package budget must cap at 128.
        const symbolFeatures = Array.from({ length: 130 }, (_, i) =>
            feature(`symbol:s${i}`, 'Point', [1.5, 1.5], {
                kind: 'symbol',
                symbolId: `sym:Big${i}`,
                fileId: 'pkg/big/big.go',
                packageId: 'pkg/big',
                name: `BigSym${i}`,
                symbolKind: 'Function',
                loc: 10,
                degree: 200 - i, // descending degree so top-128 are symbols 0..127
            }),
        )

        const data: MapGeoJSON = {
            type: 'FeatureCollection',
            features: [
                feature('district:pkg/big', 'Polygon', [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], {
                    kind: 'district', packageId: 'pkg/big', islandCount: 1, fileCount: 1, spread: 0.2, color: '#d4a574',
                }),
                feature('building:big', 'Polygon', [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]], {
                    kind: 'building', fileId: 'pkg/big/big.go', packageId: 'pkg/big', name: 'big.go', color: '#d4a574',
                }),
                ...symbolFeatures,
            ],
        }

        const model = await buildUaCardsModel(data)

        expect(model.stats.symbols).toBe(130)
        // Per-package cap: at most 128 are rendered
        expect(model.stats.renderedSymbols).toBe(128)

        // The top-128 by degree (sym:Big0 through sym:Big127) must appear in the detail slice
        const bigDetail = model.detailByPackage.get('pkg/big')
        const renderedSymbolNodeIds = new Set(bigDetail?.nodes.filter((n) => n.data.kind === 'symbol').map((n) => n.id))
        expect(renderedSymbolNodeIds.size).toBe(128)
        // The lowest-degree symbol (sym:Big129, degree=71) must NOT be rendered
        expect(renderedSymbolNodeIds.has('sym:sym:Big129')).toBe(false)
    })

    it('total renderedSymbols equals the sum of per-package rendered counts', async () => {
        // pkgA: 3 symbols, pkgB: 4 symbols — both well under the 128 cap.
        const data: MapGeoJSON = {
            type: 'FeatureCollection',
            features: [
                feature('district:pkg/a', 'Polygon', [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], {
                    kind: 'district', packageId: 'pkg/a', islandCount: 1, fileCount: 1, spread: 0.1, color: '#d4a574',
                }),
                feature('district:pkg/b', 'Polygon', [[[20, 0], [30, 0], [30, 10], [20, 10], [20, 0]]], {
                    kind: 'district', packageId: 'pkg/b', islandCount: 1, fileCount: 1, spread: 0.1, color: '#4a7c9b',
                }),
                feature('building:fa', 'Polygon', [[[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]], {
                    kind: 'building', fileId: 'pkg/a/a.go', packageId: 'pkg/a', name: 'a.go', color: '#d4a574',
                }),
                feature('building:fb', 'Polygon', [[[21, 1], [22, 1], [22, 2], [21, 2], [21, 1]]], {
                    kind: 'building', fileId: 'pkg/b/b.go', packageId: 'pkg/b', name: 'b.go', color: '#4a7c9b',
                }),
                feature('symbol:a1', 'Point', [1.5, 1.5], { kind: 'symbol', symbolId: 'sym:A1', fileId: 'pkg/a/a.go', name: 'A1', symbolKind: 'Function', loc: 5, degree: 3 }),
                feature('symbol:a2', 'Point', [1.5, 1.5], { kind: 'symbol', symbolId: 'sym:A2', fileId: 'pkg/a/a.go', name: 'A2', symbolKind: 'Function', loc: 4, degree: 2 }),
                feature('symbol:a3', 'Point', [1.5, 1.5], { kind: 'symbol', symbolId: 'sym:A3', fileId: 'pkg/a/a.go', name: 'A3', symbolKind: 'Function', loc: 3, degree: 1 }),
                feature('symbol:b1', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:B1', fileId: 'pkg/b/b.go', name: 'B1', symbolKind: 'Method', loc: 8, degree: 5 }),
                feature('symbol:b2', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:B2', fileId: 'pkg/b/b.go', name: 'B2', symbolKind: 'Method', loc: 6, degree: 4 }),
                feature('symbol:b3', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:B3', fileId: 'pkg/b/b.go', name: 'B3', symbolKind: 'Method', loc: 4, degree: 2 }),
                feature('symbol:b4', 'Point', [21.5, 1.5], { kind: 'symbol', symbolId: 'sym:B4', fileId: 'pkg/b/b.go', name: 'B4', symbolKind: 'Method', loc: 2, degree: 1 }),
            ],
        }

        const model = await buildUaCardsModel(data)

        expect(model.stats.symbols).toBe(7)
        // Total rendered = pkgA (3) + pkgB (4) = 7
        expect(model.stats.renderedSymbols).toBe(7)
        expect(model.stats.hiddenSymbols).toBe(0)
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
