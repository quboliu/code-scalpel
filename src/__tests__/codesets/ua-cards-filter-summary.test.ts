import { describe, expect, it } from 'vitest'

import type { CardsGraphModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import {
    buildCardsFilterSummary,
    enableAllCardsFilterGroup,
    isCardsFilterGroupFullyEnabled,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsFilterSummary'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'
import { createInitialFilterState } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph'

describe('ua cards filter summary', () => {
    it('describes the full view when every dimension is enabled', () => {
        const model = modelWithLayers(2)
        const filters = enableAllCardsFilterGroup(createInitialFilterState(model), 'nodeKinds')
        const summary = buildCardsFilterSummary(filters, model, getCardsLocale('zh'))

        expect(summary.activeGroupCount).toBe(0)
        expect(summary.label).toBe('完整视图，没有启用额外筛选。')
        expect(summary.groups.find((group) => group.key === 'layers')).toMatchObject({
            active: 2,
            total: 2,
            filtered: false,
        })
    })

    it('summarizes filtered groups with localized labels', () => {
        const model = modelWithLayers(3)
        const filters = createInitialFilterState(model)
        filters.nodeKinds.symbol = false
        filters.complexities.complex = false
        filters.layerIds = new Set(['layer-1'])

        const summary = buildCardsFilterSummary(filters, model, getCardsLocale('en'))

        expect(summary.activeGroupCount).toBe(3)
        expect(summary.label).toBe('Nodes 4/5, Complexity 2/3, Layers 1/3')
    })

    it('enables all values for record-backed filter groups', () => {
        const model = modelWithLayers(1)
        const filters = createInitialFilterState(model)
        filters.nodeKinds.file = false
        filters.edgeCategories.behavioral = false

        const nodeKindsEnabled = enableAllCardsFilterGroup(filters, 'nodeKinds')
        const edgeCategoriesEnabled = enableAllCardsFilterGroup(filters, 'edgeCategories')

        expect(Object.values(nodeKindsEnabled.nodeKinds).every(Boolean)).toBe(true)
        expect(Object.values(edgeCategoriesEnabled.edgeCategories).every(Boolean)).toBe(true)
        expect(isCardsFilterGroupFullyEnabled(nodeKindsEnabled, model, 'nodeKinds')).toBe(true)
    })

    it('clears layer filters instead of treating all selected layers as inactive', () => {
        const model = modelWithLayers(2)
        const filters = createInitialFilterState(model)
        filters.layerIds = new Set(['layer-1', 'layer-2'])

        expect(isCardsFilterGroupFullyEnabled(filters, model, 'layers')).toBe(false)

        const enabled = enableAllCardsFilterGroup(filters, 'layers')

        expect(enabled.layerIds.size).toBe(0)
        expect(isCardsFilterGroupFullyEnabled(enabled, model, 'layers')).toBe(true)
    })
})

function modelWithLayers(count: number): CardsGraphModel {
    const layers: CardsGraphModel['layers'] = Array.from({ length: count }, (_, index) => ({
        id: `layer-${index + 1}`,
        nodeId: `node:layer-${index + 1}`,
        title: `Layer ${index + 1}`,
        color: '#d4a574',
        packages: [],
        packageCount: 0,
        fileCount: 0,
        symbolCount: 0,
    }))

    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers,
        packages: [],
        files: [],
        symbols: [],
        relations: [],
        nodeToSelection: new Map(),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 0,
            files: 0,
            symbols: 0,
            renderedSymbols: 0,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
    }
}
