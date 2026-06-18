import type { CardsNodeKind, CardsSelection } from './cardsModel'

export type SearchMode = 'fuzzy' | 'semantic'
export type CardsComplexity = 'simple' | 'moderate' | 'complex'

export type CardsSearchResult = {
    nodeId: string
    label: string
    type: string
    detail: string
    relevance: number
    selection: CardsSelection
}

export type CodeViewerSelection =
    | { kind: 'file'; file: Extract<CardsSelection, { kind: 'file' }>['file'] }
    | { kind: 'symbol'; symbol: Extract<CardsSelection, { kind: 'symbol' }>['symbol']; file?: Extract<CardsSelection, { kind: 'symbol' }>['file'] }

export type PathFinderResult = {
    nodeIds: string[]
    edgeIds: string[]
}

export type CardsFilterState = {
    nodeKinds: Record<CardsNodeKind, boolean>
    complexities: Record<CardsComplexity, boolean>
    layerIds: Set<string>
    edgeTypes: Record<string, boolean>
}

export type NodeLocalizationOptions = {
    isPackageDetail?: boolean
    isExpanded?: boolean
}

export const INITIAL_NODE_KIND_FILTERS: Record<CardsNodeKind, boolean> = {
    package: true,
    file: true,
    symbol: true,
}

export const INITIAL_COMPLEXITY_FILTERS: Record<CardsComplexity, boolean> = {
    simple: true,
    moderate: true,
    complex: true,
}

export const EMPTY_FILE_IDS = new Set<string>()
export const FILE_CARD_W = 220
export const FILE_CARD_H = 112
export const SYMBOL_CARD_W = 220
export const SYMBOL_CARD_H = 104
