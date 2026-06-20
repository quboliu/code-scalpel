import type { CardsNodeKind, CardsSelection } from './cardsModel'

export type SearchMode = 'fuzzy' | 'semantic'
export type CardsGraphViewMode = 'structural' | 'domain' | 'knowledge'
export type CardsSearchResultScope = 'structure' | 'knowledge' | 'domain'
export type CardsComplexity = 'simple' | 'moderate' | 'complex'
export type CardsEdgeCategory =
    | 'structural'
    | 'behavioral'
    | 'data-flow'
    | 'dependencies'
    | 'semantic'
    | 'infrastructure'
    | 'domain'
    | 'knowledge'

export type CardsSearchResult = {
    nodeId: string
    revealNodeId?: string
    label: string
    type: string
    detail: string
    relevance: number
    scope?: CardsSearchResultScope
    source?: CardsGraphViewMode
    selection?: CardsSelection
}

export type CodeViewerSelection =
    | { kind: 'file'; file: Extract<CardsSelection, { kind: 'file' }>['file'] }
    | { kind: 'symbol'; symbol: Extract<CardsSelection, { kind: 'symbol' }>['symbol']; file?: Extract<CardsSelection, { kind: 'symbol' }>['file'] }

export type PathFinderResult = {
    source: CardsGraphViewMode
    mode: CardsGraphViewMode
    nodeIds: string[]
    edgeIds: string[]
}

export type PathFinderRevealRequest = {
    source: CardsGraphViewMode
    nodeId: string
}

export type CardsFilterState = {
    nodeKinds: Record<CardsNodeKind, boolean>
    complexities: Record<CardsComplexity, boolean>
    layerIds: Set<string>
    edgeCategories: Record<CardsEdgeCategory, boolean>
}

export type NodeLocalizationOptions = {
    isPackageDetail?: boolean
    isExpanded?: boolean
}

export const INITIAL_NODE_KIND_FILTERS: Record<CardsNodeKind, boolean> = {
    container: true,
    package: true,
    file: true,
    symbol: false,
    portal: true,
}

export const INITIAL_COMPLEXITY_FILTERS: Record<CardsComplexity, boolean> = {
    simple: true,
    moderate: true,
    complex: true,
}

export const ALL_CARDS_EDGE_CATEGORIES: CardsEdgeCategory[] = [
    'structural',
    'behavioral',
    'data-flow',
    'dependencies',
    'semantic',
    'infrastructure',
    'domain',
    'knowledge',
]

export const CARDS_EDGE_CATEGORY_MAP: Record<CardsEdgeCategory, string[]> = {
    structural: ['imports', 'exports', 'contains', 'inherits', 'implements'],
    behavioral: ['calls', 'subscribes', 'publishes', 'middleware'],
    'data-flow': ['reads_from', 'writes_to', 'transforms', 'validates'],
    dependencies: ['depends_on', 'tested_by', 'configures'],
    semantic: ['related', 'similar_to'],
    infrastructure: ['deploys', 'serves', 'provisions', 'triggers', 'migrates', 'documents', 'routes', 'defines_schema'],
    domain: ['contains_flow', 'flow_step', 'cross_domain'],
    knowledge: ['cites', 'contradicts', 'builds_on', 'exemplifies', 'categorized_under', 'authored_by', 'mentions', 'links_to'],
}

export const INITIAL_EDGE_CATEGORY_FILTERS: Record<CardsEdgeCategory, boolean> = {
    structural: true,
    behavioral: true,
    'data-flow': true,
    dependencies: true,
    semantic: true,
    infrastructure: true,
    domain: true,
    knowledge: true,
}

export const EMPTY_FILE_IDS = new Set<string>()
export const FILE_CARD_W = 220
export const FILE_CARD_H = 112
export const SYMBOL_CARD_W = 220
export const SYMBOL_CARD_H = 104
