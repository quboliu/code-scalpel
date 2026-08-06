import ELK from 'elkjs/lib/elk.bundled.js'
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'

import type { CardsGraphIssue } from './cardsModel'
import type { CardsDomainFlowNode, CardsDomainSlice } from './cardsDomainGraph'

export type CardsDomainLayoutMode = 'overview' | 'detail'
export type CardsDomainLayoutResult = {
    slice: CardsDomainSlice
    issues: CardsGraphIssue[]
}

const elk = new ELK()

const FALLBACK_WIDTH = 260
const FALLBACK_HEIGHT = 120

const BASE_OPTIONS: Record<string, string> = {
    algorithm: 'layered',
    'elk.direction': 'RIGHT',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
    'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
    'elk.padding': '[top=36,left=36,right=36,bottom=36]',
}

const MODE_OPTIONS: Record<CardsDomainLayoutMode, Record<string, string>> = {
    overview: {
        'elk.spacing.nodeNode': '92',
        'elk.layered.spacing.nodeNodeBetweenLayers': '140',
    },
    detail: {
        'elk.spacing.nodeNode': '70',
        'elk.layered.spacing.nodeNodeBetweenLayers': '110',
    },
}

export async function layoutCardsDomainSlice(
    slice: CardsDomainSlice,
    mode: CardsDomainLayoutMode,
): Promise<CardsDomainSlice> {
    return (await layoutCardsDomainSliceWithIssues(slice, mode)).slice
}

export async function layoutCardsDomainSliceWithIssues(
    slice: CardsDomainSlice,
    mode: CardsDomainLayoutMode,
): Promise<CardsDomainLayoutResult> {
    if (slice.nodes.length === 0) return { slice, issues: [] }

    const nodeIds = new Set(slice.nodes.map((node) => node.id))
    const graph: ElkNode = {
        id: `cards-domain-${mode}`,
        layoutOptions: { ...BASE_OPTIONS, ...MODE_OPTIONS[mode] },
        children: slice.nodes.map((node) => ({
            id: node.id,
            width: readNodeDimension(node, 'width', FALLBACK_WIDTH),
            height: readNodeDimension(node, 'height', FALLBACK_HEIGHT),
        })),
        edges: slice.edges
            .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
            .map((edge, index): ElkExtendedEdge => ({
                id: edge.id ?? `cards-domain-edge-${index}`,
                sources: [edge.source],
                targets: [edge.target],
            })),
    }

    try {
        const positioned = await elk.layout(graph)
        const positions = new Map((positioned.children ?? []).map((node) => [
            node.id,
            { x: node.x ?? 0, y: node.y ?? 0 },
        ]))
        return {
            issues: [],
            slice: {
                nodes: slice.nodes.map((node) => ({
                    ...node,
                    position: positions.get(node.id) ?? node.position,
                })),
                edges: slice.edges,
            },
        }
    } catch (error) {
        console.warn('[cards-domain-elk] layout failed, falling back to static positions', error)
        return {
            slice,
            issues: [{
                level: 'fatal',
                category: 'cards-domain-elk-layout-failed',
                message: `Cards domain ${mode} layout failed; fallback positions were used. ${error instanceof Error ? error.message : String(error)}`,
            }],
        }
    }
}

function readNodeDimension(node: CardsDomainFlowNode, key: 'width' | 'height', fallback: number): number {
    const value = node.style?.[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string') {
        const parsed = Number.parseFloat(value)
        if (Number.isFinite(parsed)) return parsed
    }
    return fallback
}
