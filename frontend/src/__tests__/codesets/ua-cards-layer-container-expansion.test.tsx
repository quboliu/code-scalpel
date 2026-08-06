import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useCardsLayerContainerExpansion } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsLayerContainerExpansion'
import type {
    CardsFlowNode,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsSelection,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

const ACTIVE_LAYER_ID = 'layer:backend'

describe('useCardsLayerContainerExpansion', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('toggles active layer containers and exposes pending focus for expanded containers', () => {
        const { result } = renderLayerContainerExpansion()

        act(() => result.current.toggleLayerContainer('container:folder:auth'))

        expect(activeExpandedIds(result.current)).toEqual(['container:folder:auth'])
        expect(result.current.pendingContainerFocusId).toBe('container:folder:auth')

        act(() => result.current.clearPendingContainerFocus())
        expect(result.current.pendingContainerFocusId).toBeNull()

        act(() => result.current.toggleLayerContainer('container:folder:auth'))
        expect(activeExpandedIds(result.current)).toEqual([])
    })

    it('does not expand containers without an active layer', () => {
        const { result } = renderLayerContainerExpansion({ activeLayerId: null })

        act(() => result.current.toggleLayerContainer('container:folder:auth'))

        expect(activeExpandedIds(result.current)).toEqual([])
        expect(result.current.pendingContainerFocusId).toBeNull()
    })

    it('expands the containing layer container before revealing a package selection', () => {
        const model = modelFixture()
        const { result } = renderLayerContainerExpansion({ model })

        act(() => result.current.expandLayerContainerForSelection(packageSelection(model, 'pkg/auth/oauth')))

        expect(activeExpandedIds(result.current)).toEqual(['container:folder:auth'])

        act(() => result.current.expandLayerContainerForSelection(packageSelection(model, 'pkg/auth/oauth')))
        expect(activeExpandedIds(result.current)).toEqual(['container:folder:auth'])
    })

    it('auto-expands visible containers on zoom in and retracts only auto-expanded containers on zoom out', () => {
        const { result } = renderLayerContainerExpansion()
        const nodes = [containerNode('container:visible', 0, 0), containerNode('container:outside', 2000, 2000)]

        act(() => result.current.expandLayerContainersInViewport({ x: 0, y: 0, zoom: 0.8 }, { width: 640, height: 480 }, nodes))
        act(() => result.current.expandLayerContainersInViewport({ x: 0, y: 0, zoom: 1.2 }, { width: 640, height: 480 }, nodes))
        act(() => vi.advanceTimersByTime(180))

        expect(activeExpandedIds(result.current)).toEqual(['container:visible'])

        act(() => result.current.expandLayerContainersInViewport({ x: 0, y: 0, zoom: 0.5 }, { width: 640, height: 480 }, nodes))
        act(() => vi.advanceTimersByTime(180))

        expect(activeExpandedIds(result.current)).toEqual([])
    })

    it('keeps manually collapsed containers collapsed during zoom auto-expand', () => {
        const { result } = renderLayerContainerExpansion()
        const nodes = [containerNode('container:visible', 0, 0)]

        act(() => result.current.toggleLayerContainer('container:visible'))
        act(() => result.current.toggleLayerContainer('container:visible'))
        act(() => result.current.expandLayerContainersInViewport({ x: 0, y: 0, zoom: 0.8 }, { width: 640, height: 480 }, nodes))
        act(() => result.current.expandLayerContainersInViewport({ x: 0, y: 0, zoom: 1.2 }, { width: 640, height: 480 }, nodes))
        act(() => vi.advanceTimersByTime(180))

        expect(activeExpandedIds(result.current)).toEqual([])
    })

    it('clears pending container focus when the active layer context changes', () => {
        const model = modelFixture()
        const initialProps: { activeLayerId: string | null; activePackageId: string | null } = {
            activeLayerId: ACTIVE_LAYER_ID,
            activePackageId: null,
        }
        const { result, rerender } = renderHook(
            ({ activeLayerId, activePackageId }: { activeLayerId: string | null; activePackageId: string | null }) => (
                useCardsLayerContainerExpansion({ activeLayerId, activePackageId, model })
            ),
            { initialProps },
        )

        act(() => result.current.toggleLayerContainer('container:folder:auth'))
        expect(result.current.pendingContainerFocusId).toBe('container:folder:auth')

        rerender({ activeLayerId: ACTIVE_LAYER_ID, activePackageId: 'pkg/auth/login' })

        expect(result.current.pendingContainerFocusId).toBeNull()
    })
})

function renderLayerContainerExpansion({
    activeLayerId = ACTIVE_LAYER_ID,
    activePackageId = null,
    model = modelFixture(),
}: {
    activeLayerId?: string | null
    activePackageId?: string | null
    model?: CardsGraphModel
} = {}) {
    return renderHook(() => useCardsLayerContainerExpansion({ activeLayerId, activePackageId, model }))
}

function activeExpandedIds(result: ReturnType<typeof useCardsLayerContainerExpansion>): string[] {
    return Array.from(result.activeExpandedLayerContainerIds).sort((a, b) => a.localeCompare(b))
}

function modelFixture(): CardsGraphModel {
    const packages = [
        packageFixture('pkg/auth/login', 'pkg:auth/login'),
        packageFixture('pkg/auth/oauth', 'pkg:auth/oauth'),
        packageFixture('pkg/cart/cart', 'pkg:cart/cart'),
        packageFixture('pkg/cart/checkout', 'pkg:cart/checkout'),
    ]
    const layer: CardsLayer = {
        id: ACTIVE_LAYER_ID,
        nodeId: `layer:${ACTIVE_LAYER_ID}`,
        title: 'Backend',
        color: '#d4a574',
        packageCount: packages.length,
        fileCount: 0,
        symbolCount: 0,
        packages,
    }
    const nodes = [
        pkgNode('pkg:auth/login', 'src/auth/login.go', 0, 0),
        pkgNode('pkg:auth/oauth', 'src/auth/oauth.go', 360, 0),
        pkgNode('pkg:cart/cart', 'src/cart/cart.go', 0, 260),
        pkgNode('pkg:cart/checkout', 'src/cart/checkout.go', 360, 260),
    ]
    const nodeToSelection = new Map<string, CardsSelection>()
    for (const pkg of packages) {
        nodeToSelection.set(pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg })
    }

    return {
        nodes,
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map([[ACTIVE_LAYER_ID, { nodes, edges: [] }]]),
        layerByPackage: new Map(packages.map((pkg) => [pkg.id, layer])),
        detailByPackage: new Map(),
        layers: [layer],
        packages,
        files: [],
        symbols: [],
        relations: [],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: packages.length,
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

function packageSelection(model: CardsGraphModel, packageId: string): Extract<CardsSelection, { kind: 'package' }> {
    const pkg = model.packages.find((item) => item.id === packageId)
    if (!pkg) throw new Error(`Missing fixture package ${packageId}`)
    return { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }
}

function packageFixture(id: string, nodeId: string): CardsPackage {
    return {
        id,
        nodeId,
        title: id,
        color: '#d4a574',
        islandCount: 1,
        fileCount: 0,
        spread: 0,
        files: [],
    }
}

function pkgNode(id: string, path: string, x: number, y: number): CardsFlowNode {
    return {
        id,
        type: 'package-card',
        position: { x, y },
        data: {
            kind: 'package',
            label: id.replace(/^pkg:/, ''),
            subtitle: path,
            detail: '',
            accent: '#d4a574',
            metric: '',
        },
        style: { width: 300, height: 180 },
    }
}

function containerNode(id: string, x: number, y: number): CardsFlowNode {
    return {
        id,
        type: 'container-card',
        position: { x, y },
        data: {
            kind: 'container',
            label: id,
            subtitle: ACTIVE_LAYER_ID,
            detail: '',
            accent: '#8fd8c0',
            metric: '',
            containerId: id,
        },
        style: { width: 360, height: 168 },
    }
}
