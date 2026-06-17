import { describe, expect, it } from 'vitest'

import type { MapGeoJSON } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi'
import { buildCardsGraphModel, LOOSE_PACKAGE_ID } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { projectCardsGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsProjection'
import {
    buildCardsLayers,
    buildCardsMapFeatureCollection,
    cardsMapBounds,
    CARDS_FILE_EDGE_LAYER_ID,
    CARDS_FILE_EDGE_SELECTED_HALO_LAYER_ID,
    CARDS_FILE_EDGE_SELECTED_LAYER_ID,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsMapLibre'

function feature(
    id: string,
    kind: string,
    properties: Record<string, unknown>,
    geometry: GeoJSON.Geometry = { type: 'Point', coordinates: [0, 0] },
): GeoJSON.Feature {
    return {
        type: 'Feature',
        id,
        geometry,
        properties: { kind, ...properties },
    }
}

function sampleGeoJSON(): MapGeoJSON {
    return {
        type: 'FeatureCollection',
        properties: {
            layoutVersion: 'v-test',
            counts: { districts: 1, buildings: 2, edges: 1 },
        },
        features: [
            feature('district:pkg/rag#0', 'district', {
                packageId: 'pkg/rag',
                label: 'rag',
                color: '#0ea5e9',
                fileCount: 1,
                islandCount: 2,
                spread: 0.42,
            }),
            feature('building:pkg/rag/context.go', 'building', {
                fileId: 'pkg/rag/context.go',
                name: 'context.go',
                packageId: 'pkg/rag',
                color: '#0ea5e9',
            }, { type: 'Polygon', coordinates: [[[10, 10], [18, 10], [18, 14], [10, 14], [10, 10]]] }),
            feature('building:loose.go', 'building', {
                fileId: 'loose.go',
                name: 'loose.go',
                color: '#64748b',
            }, { type: 'Polygon', coordinates: [[[80, 48], [88, 48], [88, 54], [80, 54], [80, 48]]] }),
            feature('symbol:ContextAssembler', 'symbol', {
                symbolId: 'ContextAssembler',
                fileId: 'pkg/rag/context.go',
                name: 'ContextAssembler',
                symbolKind: 'Struct',
                loc: 20,
            }),
            feature('symbol:NewContextAssembler', 'symbol', {
                symbolId: 'NewContextAssembler',
                fileId: 'pkg/rag/context.go',
                name: 'NewContextAssembler',
                symbolKind: 'Function',
                loc: 12,
            }),
            feature('symbol:LooseHandler', 'symbol', {
                symbolId: 'LooseHandler',
                fileId: 'loose.go',
                name: 'LooseHandler',
                symbolKind: 'Function',
                loc: 8,
            }),
            feature('reledge:CALLS:NewContextAssembler|ContextAssembler', 'relEdge', {
                pathId: 'CALLS:NewContextAssembler:ContextAssembler',
                relType: 'CALLS',
                source: 'NewContextAssembler',
                target: 'ContextAssembler',
                scope: 'intra',
            }),
            feature('reledge:CALLS:LooseHandler|ContextAssembler', 'relEdge', {
                pathId: 'CALLS:LooseHandler:ContextAssembler',
                relType: 'CALLS',
                source: 'LooseHandler',
                target: 'ContextAssembler',
                scope: 'cross-file',
            }),
        ],
    }
}

describe('cards graph model', () => {
    it('builds package and file cards from map GeoJSON facts', () => {
        const model = buildCardsGraphModel(sampleGeoJSON())

        expect(model.layoutVersion).toBe('v-test')
        expect(model.totals.files).toBe(2)
        expect(model.totals.symbols).toBe(3)
        expect(model.totals.relations).toBe(2)

        const rag = model.packages.find((pkg) => pkg.id === 'pkg/rag')
        expect(rag).toBeTruthy()
        expect(rag?.islandCount).toBe(2)
        expect(rag?.files.map((file) => file.id)).toEqual(['pkg/rag/context.go'])

        const file = model.files.find((item) => item.id === 'pkg/rag/context.go')
        expect(file?.symbolCount).toBe(2)
        expect(file?.loc).toBe(32)
        expect(file?.dominantRelation).toEqual({ type: 'CALLS', count: 2 })
        expect(file?.layoutAnchor).toEqual({ x: 14, y: 12 })
    })

    it('keeps files without package membership in Loose Files instead of inventing unknown packages', () => {
        const model = buildCardsGraphModel(sampleGeoJSON())

        expect(model.packages.some((pkg) => pkg.id === 'unknown')).toBe(false)
        const loose = model.packages.find((pkg) => pkg.id === LOOSE_PACKAGE_ID)
        expect(loose).toBeTruthy()
        expect(loose?.files.map((file) => file.id)).toEqual(['loose.go'])
        expect(model.totals.looseFiles).toBe(1)
    })

    it('projects cards deterministically from geometry anchors instead of a simple row grid', () => {
        const model = buildCardsGraphModel(sampleGeoJSON())
        const first = projectCardsGraph(model)
        const second = projectCardsGraph(model)

        expect(second).toEqual(first)
        expect(first.files.length).toBe(2)
        expect(first.width).toBeGreaterThan(0)
        expect(first.height).toBeGreaterThan(0)

        const context = first.files.find((item) => item.file.id === 'pkg/rag/context.go')!
        const loose = first.files.find((item) => item.file.id === 'loose.go')!
        expect(loose.x).toBeGreaterThan(context.x)
        expect(loose.y).not.toBe(context.y)
    })

    it('keeps every file card inside a non-overlapping package domain', () => {
        const projection = projectCardsGraph(buildCardsGraphModel(sampleGeoJSON()))

        for (const file of projection.files) {
            const pkg = projection.packages.find((item) => item.package.id === file.packageId)
            expect(pkg, file.file.id).toBeTruthy()
            expect(file.x).toBeGreaterThanOrEqual(pkg!.x)
            expect(file.y).toBeGreaterThanOrEqual(pkg!.y)
            expect(file.x + file.width).toBeLessThanOrEqual(pkg!.x + pkg!.width)
            expect(file.y + file.height).toBeLessThanOrEqual(pkg!.y + pkg!.height)
        }

        for (let i = 0; i < projection.packages.length; i += 1) {
            for (let j = i + 1; j < projection.packages.length; j += 1) {
                expect(rectsOverlap(projection.packages[i], projection.packages[j])).toBe(false)
            }
        }
    })

    it('adapts cards projection into MapLibre features without changing identity', () => {
        const model = buildCardsGraphModel(sampleGeoJSON())
        const projection = projectCardsGraph(model)
        const collection = buildCardsMapFeatureCollection(model, projection, { query: 'context', selectedFileId: 'pkg/rag/context.go' })

        expect(collection.features.filter((item) => item.properties.kind === 'package')).toHaveLength(model.packages.length)
        expect(collection.features.filter((item) => item.properties.kind === 'package-label')).toHaveLength(model.packages.length)
        expect(collection.features.filter((item) => item.properties.kind === 'file')).toHaveLength(model.files.length)
        expect(collection.features.filter((item) => item.properties.kind === 'file-label')).toHaveLength(model.files.length)
        expect(collection.features.filter((item) => item.properties.kind === 'file-edge')).toHaveLength(1)
        expect(collection.bbox).toEqual(cardsMapBounds(projection))

        const selectedFile = collection.features.find((item) => item.properties.kind === 'file' && item.properties.fileId === 'pkg/rag/context.go')
        const looseFile = collection.features.find((item) => item.properties.kind === 'file' && item.properties.fileId === 'loose.go')
        expect(selectedFile?.properties.selected).toBe(true)
        expect(selectedFile?.properties.matched).toBe(true)
        expect(looseFile?.properties.selected).toBe(false)
        expect(looseFile?.properties.matched).toBe(false)
        expect(selectedFile?.geometry.type).toBe('Polygon')

        const selectedEdge = collection.features.find((item) => item.properties.kind === 'file-edge')
        expect(selectedEdge?.properties.sourceFileId).toBe('loose.go')
        expect(selectedEdge?.properties.targetFileId).toBe('pkg/rag/context.go')
        expect(selectedEdge?.properties.relationCount).toBe(1)
        expect(selectedEdge?.properties.selected).toBe(true)
        expect(selectedEdge?.geometry.type).toBe('LineString')
        if (selectedEdge?.geometry.type === 'LineString') {
            expect(selectedEdge.geometry.coordinates.length).toBeGreaterThanOrEqual(9)
            const contextCenter = mapProjectionPoint(projection, fileCenter(projection.files.find((item) => item.file.id === 'pkg/rag/context.go')!))
            const looseCenter = mapProjectionPoint(projection, fileCenter(projection.files.find((item) => item.file.id === 'loose.go')!))
            const endpoints = [
                selectedEdge.geometry.coordinates[0],
                selectedEdge.geometry.coordinates[selectedEdge.geometry.coordinates.length - 1],
            ]
            for (const endpoint of endpoints) {
                expect(distance(endpoint, contextCenter)).toBeGreaterThan(0.5)
                expect(distance(endpoint, looseCenter)).toBeGreaterThan(0.5)
            }
        }

        const layerIds = buildCardsLayers().map((layer) => layer.id)
        expect(layerIds).toContain(CARDS_FILE_EDGE_LAYER_ID)
        expect(layerIds).toContain(CARDS_FILE_EDGE_SELECTED_HALO_LAYER_ID)
        expect(layerIds).toContain(CARDS_FILE_EDGE_SELECTED_LAYER_ID)
    })

    it('routes selected file edges through a shared trunk while keeping background edges hidden', () => {
        const model = buildCardsGraphModel(sampleGeoJSONWithTwoSelectedEdges())
        const projection = projectCardsGraph(model)
        const collection = buildCardsMapFeatureCollection(model, projection, { selectedFileId: 'pkg/rag/context.go' })

        const selectedEdges = collection.features
            .filter((item) => item.properties.kind === 'file-edge' && item.properties.selected)
            .map((item) => item.geometry)
            .filter((geometry): geometry is GeoJSON.LineString => geometry.type === 'LineString')

        expect(selectedEdges).toHaveLength(2)
        for (const edge of selectedEdges) {
            expect(edge.coordinates.length).toBeGreaterThanOrEqual(9)
        }
        for (let i = 0; i < 4; i += 1) {
            expect(selectedEdges[1].coordinates[i]).toEqual(selectedEdges[0].coordinates[i])
        }

        const baseEdgeLayer = buildCardsLayers().find((layer) => layer.id === CARDS_FILE_EDGE_LAYER_ID)
        expect(baseEdgeLayer?.layout).toMatchObject({ visibility: 'none' })
    })
})

function sampleGeoJSONWithTwoSelectedEdges(): MapGeoJSON {
    const base = sampleGeoJSON()
    return {
        ...base,
        features: [
            ...base.features,
            feature('building:other.go', 'building', {
                fileId: 'other.go',
                name: 'other.go',
                color: '#22c55e',
            }, { type: 'Polygon', coordinates: [[[100, 24], [108, 24], [108, 30], [100, 30], [100, 24]]] }),
            feature('symbol:OtherHandler', 'symbol', {
                symbolId: 'OtherHandler',
                fileId: 'other.go',
                name: 'OtherHandler',
                symbolKind: 'Function',
                loc: 8,
            }),
            feature('reledge:CALLS:OtherHandler|ContextAssembler', 'relEdge', {
                pathId: 'CALLS:OtherHandler:ContextAssembler',
                relType: 'CALLS',
                source: 'OtherHandler',
                target: 'ContextAssembler',
                scope: 'cross-file',
            }),
        ],
    }
}

function fileCenter(file: { x: number; y: number; width: number; height: number }): { x: number; y: number } {
    return {
        x: file.x + file.width / 2,
        y: file.y + file.height / 2,
    }
}

function mapProjectionPoint(projection: { width: number; height: number }, point: { x: number; y: number }): [number, number] {
    const scale = Math.max(projection.width / 160, projection.height / 110, 1)
    return [
        (point.x - projection.width / 2) / scale,
        (projection.height / 2 - point.y) / scale,
    ]
}

function distance(a: number[], b: [number, number]): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function rectsOverlap(
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
): boolean {
    return a.x < b.x + b.width
        && a.x + a.width > b.x
        && a.y < b.y + b.height
        && a.y + a.height > b.y
}
