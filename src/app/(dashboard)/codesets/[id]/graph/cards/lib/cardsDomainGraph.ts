import type { Edge, Node } from '@xyflow/react'

import type { CardsFile, CardsGraphModel, CardsLayer, CardsPackage, CardsSelection } from './cardsModel'
import { cardsComplexityForSelection, edgeCategoriesForRelType } from './cardsVisibleGraph'
import type { CardsLocale } from './locales'
import type { CardsFilterState } from './cardsViewTypes'

export type CardsDomainNodeKind = 'domain' | 'flow' | 'step'

export type CardsDomainNodeMetadata = Record<string, unknown> & {
    entities?: string[]
    businessRules?: string[]
    crossDomainInteractions?: string[]
    entryPoint?: string
    entryType?: string
    fileCount?: number
    symbolCount?: number
    loc?: number
}

export type CardsDomainNodeSource = {
    path?: string
    lineRange?: [number, number]
    packageId?: string
    fileId?: string
    sourceNodeId?: string
}

export type CardsDomainNodeData = Record<string, unknown> & {
    kind: CardsDomainNodeKind
    label: string
    summary: string
    metric: string
    accent: string
    sourceNodeId: string
    layerId?: string
    packageId?: string
    fileId?: string
    domainId?: string
    flowId?: string
    entryPoint?: string
    order?: number
    metadata?: CardsDomainNodeMetadata
    source?: CardsDomainNodeSource
    selected?: boolean
    onSelect?: (nodeId: string) => void
    onOpenDomain?: (domainId: string, sourceNodeId: string) => void
}

export type CardsDomainFlowNode = Node<CardsDomainNodeData>
export type CardsDomainFlowEdge = Edge<{ label?: string; relType?: string }>

export type CardsDomainSlice = {
    nodes: CardsDomainFlowNode[]
    edges: CardsDomainFlowEdge[]
}

export type CardsDomainGraphLayer = {
    id: string
    name: string
    description: string
    nodeIds: string[]
}

export type CardsDomainTourStep = {
    order: number
    title: string
    description: string
    nodeIds: string[]
    languageLesson?: string
}

export type CardsDomainGraph = {
    nodes: CardsDomainFlowNode[]
    edges: CardsDomainFlowEdge[]
    nodeById: Map<string, CardsDomainFlowNode>
    edgeIdsByNode: Map<string, Set<string>>
    layers: CardsDomainGraphLayer[]
    tour: CardsDomainTourStep[]
    stats: {
        nodes: number
        edges: number
        domains: number
        flows: number
        steps: number
    }
}

export type CardsDomainDetailOptions = {
    pinnedPackageId?: string
    pinnedFileId?: string
}

export type CardsDomainRevealTarget = {
    layerId: string
    packageId?: string
    fileId?: string
}

const DOMAIN_W = 320
const DOMAIN_H = 180
const FLOW_W = 260
const FLOW_H = 126
const STEP_W = 220
const STEP_H = 96
const MAX_DETAIL_PACKAGES = 12
const MAX_FILES_PER_PACKAGE = 4

export const CARDS_DOMAIN_NODE_SIZE = {
    domain: { width: DOMAIN_W, height: DOMAIN_H },
    flow: { width: FLOW_W, height: FLOW_H },
    step: { width: STEP_W, height: STEP_H },
} as const

export function createCardsDomainGraph(
    nodes: CardsDomainFlowNode[],
    edges: CardsDomainFlowEdge[],
    layers: CardsDomainGraphLayer[] = [],
    tour: CardsDomainTourStep[] = [],
): CardsDomainGraph {
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const validEdges = edges.filter((edge) => (
        nodeById.has(edge.source)
        && nodeById.has(edge.target)
        && edge.source !== edge.target
    ))
    const edgeIdsByNode = new Map<string, Set<string>>()
    for (const node of nodes) edgeIdsByNode.set(node.id, new Set())
    for (const edge of validEdges) {
        edgeIdsByNode.get(edge.source)?.add(edge.id)
        edgeIdsByNode.get(edge.target)?.add(edge.id)
    }
    const normalizedLayers = layers
        .map((layer) => ({
            ...layer,
            nodeIds: layer.nodeIds.filter((nodeId) => nodeById.has(nodeId)),
        }))
        .filter((layer) => layer.nodeIds.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    const normalizedTour = tour
        .slice()
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
        .map((step, index) => ({
            ...step,
            order: index,
            nodeIds: step.nodeIds.filter((nodeId) => nodeById.has(nodeId)),
        }))
        .filter((step) => step.nodeIds.length > 0)

    return {
        nodes,
        edges: validEdges,
        nodeById,
        edgeIdsByNode,
        layers: normalizedLayers,
        tour: normalizedTour,
        stats: {
            nodes: nodes.length,
            edges: validEdges.length,
            domains: nodes.filter((node) => node.data.kind === 'domain').length,
            flows: nodes.filter((node) => node.data.kind === 'flow').length,
            steps: nodes.filter((node) => node.data.kind === 'step').length,
        },
    }
}

export function buildCardsNativeDomainOverview(graph: CardsDomainGraph): CardsDomainSlice {
    const domainNodes = graph.nodes.filter((node) => node.data.kind === 'domain')
    const nodes = domainNodes.map((node, index) => ({
        ...node,
        position: overviewPosition(index, domainNodes.length),
    }))
    const nodeIds = new Set(nodes.map((node) => node.id))
    const edges = graph.edges.filter((edge) => (
        edge.data?.relType === 'cross_domain'
        && nodeIds.has(edge.source)
        && nodeIds.has(edge.target)
    ))
    return { nodes, edges }
}

export function buildCardsNativeDomainDetail(graph: CardsDomainGraph, domainId: string): CardsDomainSlice {
    const layer = graph.layers.find((candidate) => candidate.id === domainId)
    const layerNodeIds = new Set(layer?.nodeIds ?? [])
    const rawNodes = graph.nodes.filter((node) => (
        layerNodeIds.has(node.id)
        && node.data.kind !== 'domain'
    ))
    const nodes = rawNodes.map((node, index) => ({
        ...node,
        position: nativeDetailPosition(node, index),
    }))
    const nodeIds = new Set(nodes.map((node) => node.id))
    const edges = graph.edges.filter((edge) => (
        edge.data?.relType === 'flow_step'
        && nodeIds.has(edge.source)
        && nodeIds.has(edge.target)
    ))
    return { nodes, edges }
}

function nativeDetailPosition(node: CardsDomainFlowNode, index: number): { x: number; y: number } {
    if (node.data.kind === 'flow') {
        return { x: 0, y: index * 190 }
    }
    const stepIndex = Math.max(0, index)
    return {
        x: 380 + (stepIndex % 3) * 250,
        y: Math.floor(stepIndex / 3) * 150,
    }
}

export function cardsNativeDomainNodeSelected(node: CardsDomainFlowNode, selectedNodeId: string | null): boolean {
    if (!selectedNodeId) return false
    return node.id === selectedNodeId || node.data.sourceNodeId === selectedNodeId
}

export function buildCardsDomainOverview(model: CardsGraphModel, locale: CardsLocale): CardsDomainSlice {
    const nodes = model.layers.map((layer, index) => domainNode(layer, locale, overviewPosition(index, model.layers.length)))
    return {
        nodes,
        edges: buildLayerEdges(model),
    }
}

export function buildCardsDomainDetail(layer: CardsLayer, locale: CardsLocale, options: CardsDomainDetailOptions = {}): CardsDomainSlice {
    const packages = withPinned(topPackages(layer.packages, MAX_DETAIL_PACKAGES), layer.packages, options.pinnedPackageId)
    const nodes: CardsDomainFlowNode[] = []
    const edges: CardsDomainFlowEdge[] = []

    packages.forEach((pkg, packageIndex) => {
        const flowPosition = { x: 0, y: packageIndex * 220 }
        nodes.push(flowNode(pkg, layer.id, locale, flowPosition))
        const files = withPinned(topFiles(pkg.files, MAX_FILES_PER_PACKAGE), pkg.files, pkg.id === options.pinnedPackageId ? options.pinnedFileId : undefined)
        files.forEach((file, fileIndex) => {
            const stepId = `${pkg.nodeId}:step:${file.id}`
            nodes.push(stepNode(file, pkg, layer.id, locale, packageIndex, fileIndex, { x: 380 + fileIndex * 250, y: packageIndex * 220 + 10 }))
            edges.push({
                id: `domain-step:${pkg.nodeId}:${file.id}`,
                source: pkg.nodeId,
                target: stepId,
                type: 'smoothstep',
                animated: false,
                data: { relType: 'flow_step' },
                style: { stroke: 'rgba(212,165,116,.36)', strokeWidth: 1.4 },
            })
        })
    })

    return { nodes, edges }
}

export function cardsDomainRevealTargetForNode(model: CardsGraphModel, nodeId: string | null): CardsDomainRevealTarget | null {
    if (!nodeId) return null
    const selection = model.nodeToSelection.get(nodeId)
    if (!selection || selection.kind === 'layer') return null
    const pkg = packageForSelection(selection)
    if (!pkg) return null
    const layer = model.layerByPackage.get(pkg.id)
    if (!layer) return null
    return {
        layerId: layer.id,
        packageId: pkg.id,
        fileId: selection.kind === 'file' || selection.kind === 'symbol' ? selection.file?.id : undefined,
    }
}

export function isCardsDomainNodeSelected(node: CardsDomainFlowNode, model: CardsGraphModel, selectedNodeId: string | null): boolean {
    if (!selectedNodeId) return false
    if (node.data.sourceNodeId === selectedNodeId) return true

    const selection = model.nodeToSelection.get(selectedNodeId)
    if (!selection) return false

    if (selection.kind === 'layer') {
        return node.data.kind === 'domain' && node.data.layerId === selection.id
    }
    if (selection.kind === 'package') {
        return node.data.kind === 'flow' && node.data.packageId === selection.id
    }
    if (selection.kind === 'file') {
        return node.data.kind === 'step' && node.data.fileId === selection.file.id
    }
    return node.data.kind === 'step' && !!selection.file && node.data.fileId === selection.file.id
}

export function filterCardsDomainSlice(
    slice: CardsDomainSlice,
    filters: CardsFilterState,
    model: CardsGraphModel,
): CardsDomainSlice {
    const nodes = slice.nodes.filter((node) => isDomainNodeAllowed(node, filters, model))
    const visibleNodeIds = new Set(nodes.map((node) => node.id))
    const edges = slice.edges.filter((edge) => (
        visibleNodeIds.has(edge.source)
        && visibleNodeIds.has(edge.target)
        && isDomainEdgeAllowed(edge, filters)
    ))
    return { nodes, edges }
}

function domainNode(layer: CardsLayer, locale: CardsLocale, position: { x: number; y: number }): CardsDomainFlowNode {
    return {
        id: layer.nodeId,
        type: 'domain-cluster-card',
        position,
        data: {
            kind: 'domain',
            label: layer.title,
            summary: `${layer.packageCount} ${locale.common.packages}${locale.common.listSeparator}${layer.fileCount} ${locale.common.files}${locale.common.listSeparator}${layer.symbolCount} ${locale.common.symbols}`,
            metric: `${layer.packageCount} ${locale.domainView.flows}`,
            accent: layer.color,
            sourceNodeId: layer.nodeId,
            layerId: layer.id,
            domainId: layer.id,
            metadata: {
                fileCount: layer.fileCount,
                symbolCount: layer.symbolCount,
            },
            source: {
                sourceNodeId: layer.nodeId,
            },
        },
        style: { width: DOMAIN_W, height: DOMAIN_H },
    }
}

function flowNode(pkg: CardsPackage, layerId: string, locale: CardsLocale, position: { x: number; y: number }): CardsDomainFlowNode {
    return {
        id: pkg.nodeId,
        type: 'domain-flow-card',
        position,
        data: {
            kind: 'flow',
            label: pkg.title,
            summary: `${pkg.fileCount} ${locale.common.files}${locale.common.listSeparator}${packageSymbolCount(pkg)} ${locale.common.symbols}`,
            metric: `${Math.min(pkg.files.length, MAX_FILES_PER_PACKAGE)} ${locale.domainView.steps}`,
            accent: pkg.color,
            sourceNodeId: pkg.nodeId,
            layerId,
            packageId: pkg.id,
            flowId: pkg.id,
            entryPoint: pkg.title,
            metadata: {
                fileCount: pkg.fileCount,
                symbolCount: packageSymbolCount(pkg),
            },
            source: {
                packageId: pkg.id,
                sourceNodeId: pkg.nodeId,
            },
        },
        style: { width: FLOW_W, height: FLOW_H },
    }
}

function stepNode(
    file: CardsFile,
    pkg: CardsPackage,
    layerId: string,
    locale: CardsLocale,
    packageIndex: number,
    fileIndex: number,
    position: { x: number; y: number },
): CardsDomainFlowNode {
    return {
        id: `${pkg.nodeId}:step:${file.id}`,
        type: 'domain-step-card',
        position,
        data: {
            kind: 'step',
            label: file.name,
            summary: `${file.symbolCount} ${locale.common.symbols}${locale.common.listSeparator}${file.loc} LOC`,
            metric: pkg.title,
            accent: file.color,
            sourceNodeId: file.nodeId,
            layerId,
            packageId: pkg.id,
            fileId: file.id,
            order: packageIndex * MAX_FILES_PER_PACKAGE + fileIndex + 1,
            metadata: {
                symbolCount: file.symbolCount,
                loc: file.loc,
            },
            source: {
                path: file.id,
                packageId: pkg.id,
                fileId: file.id,
                sourceNodeId: file.nodeId,
            },
        },
        style: { width: STEP_W, height: STEP_H },
    }
}

function buildLayerEdges(model: CardsGraphModel): CardsDomainFlowEdge[] {
    const edgeWeights = new Map<string, { source: string; target: string; weight: number }>()

    for (const relation of model.relations) {
        const sourceLayer = layerIdForNode(model, relation.sourceNodeId)
        const targetLayer = layerIdForNode(model, relation.targetNodeId)
        if (!sourceLayer || !targetLayer || sourceLayer === targetLayer) continue
        const key = `${sourceLayer.nodeId}->${targetLayer.nodeId}`
        const current = edgeWeights.get(key)
        if (current) current.weight += 1
        else edgeWeights.set(key, { source: sourceLayer.nodeId, target: targetLayer.nodeId, weight: 1 })
    }

    return Array.from(edgeWeights.values()).map((edge) => ({
        id: `domain-cross:${edge.source}:${edge.target}`,
        source: edge.source,
        target: edge.target,
        type: 'smoothstep',
        label: String(edge.weight),
        animated: true,
        style: { stroke: 'rgba(212,165,116,.5)', strokeDasharray: '6 4', strokeWidth: Math.min(4, 1.2 + edge.weight / 24) },
        labelStyle: { fill: 'rgba(245,240,235,.72)', fontSize: 10 },
        labelBgStyle: { fill: 'rgba(18,18,18,.88)', fillOpacity: 0.9 },
        labelBgPadding: [5, 3],
        labelBgBorderRadius: 4,
        data: { label: String(edge.weight), relType: 'cross_domain' },
    }))
}

function isDomainNodeAllowed(node: CardsDomainFlowNode, filters: CardsFilterState, model: CardsGraphModel): boolean {
    if (node.data.kind === 'domain' && !filters.nodeKinds.package) return false
    if (node.data.kind === 'flow' && !filters.nodeKinds.package) return false
    if (node.data.kind === 'step' && !filters.nodeKinds.file) return false

    if (filters.layerIds.size > 0 && (!node.data.layerId || !filters.layerIds.has(node.data.layerId))) return false

    const selection = model.nodeToSelection.get(node.data.sourceNodeId)
    const complexity = cardsComplexityForSelection(selection, node.data.sourceNodeId)
    return filters.complexities[complexity]
}

function isDomainEdgeAllowed(edge: CardsDomainFlowEdge, filters: CardsFilterState): boolean {
    const relType = edge.data?.relType
    if (!relType) return true
    const categories = edgeCategoriesForRelType(relType)
    if (categories.length === 0) return true
    return categories.some((category) => filters.edgeCategories[category])
}

function layerIdForNode(model: CardsGraphModel, nodeId: string): CardsLayer | null {
    const selection = model.nodeToSelection.get(nodeId)
    const pkg = packageForSelection(selection)
    if (!pkg) return null
    return model.layerByPackage.get(pkg.id) ?? null
}

function packageForSelection(selection: CardsSelection | undefined): CardsPackage | null {
    if (!selection) return null
    if (selection.kind === 'package') return selection.pkg
    if (selection.kind === 'file') return selection.pkg ?? null
    if (selection.kind === 'symbol') return selection.pkg ?? null
    return null
}

function overviewPosition(index: number, total: number): { x: number; y: number } {
    const columns = Math.max(2, Math.ceil(Math.sqrt(total)))
    const col = index % columns
    const row = Math.floor(index / columns)
    return { x: col * 390, y: row * 250 }
}

function topPackages(packages: CardsPackage[], limit: number): CardsPackage[] {
    return [...packages]
        .sort((a, b) => packageSymbolCount(b) - packageSymbolCount(a) || b.fileCount - a.fileCount || a.title.localeCompare(b.title))
        .slice(0, limit)
}

function topFiles(files: CardsFile[], limit: number): CardsFile[] {
    return [...files]
        .sort((a, b) => b.symbolCount - a.symbolCount || b.loc - a.loc || a.name.localeCompare(b.name))
        .slice(0, limit)
}

function withPinned<T extends { id: string }>(items: T[], allItems: T[], pinnedId: string | undefined): T[] {
    if (!pinnedId || items.some((item) => item.id === pinnedId)) return items
    const pinned = allItems.find((item) => item.id === pinnedId)
    return pinned ? [...items, pinned] : items
}

function packageSymbolCount(pkg: CardsPackage): number {
    return pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
}
