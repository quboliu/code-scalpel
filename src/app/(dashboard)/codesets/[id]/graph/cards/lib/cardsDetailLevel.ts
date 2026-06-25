import type { CardsNodeKind, CardsPackage, CardsSelection } from './cardsModel'

export type CardsDetailLevel = 'file' | 'symbol'
export type ResolvedCardsDetailLevel = CardsDetailLevel | 'custom'

export const CARDS_DETAIL_LEVELS: CardsDetailLevel[] = ['file', 'symbol']

/** 判断 symbol kind 是否属于 Function / Method 类别（对应 UA 的 showFunctionsInClassView 子开关）。 */
export function isFunctionSymbolKind(kind: string): boolean {
    return kind === 'Function' || kind === 'Method'
}

export function nodeKindsForCardsDetailLevel(level: CardsDetailLevel): Record<CardsNodeKind, boolean> {
    if (level === 'file') {
        return { container: true, package: true, file: true, symbol: false, portal: true }
    }
    return { container: true, package: true, file: true, symbol: true, portal: true }
}

export function resolveCardsDetailLevel(nodeKinds: Record<CardsNodeKind, boolean>): ResolvedCardsDetailLevel {
    for (const level of CARDS_DETAIL_LEVELS) {
        if (sameNodeKinds(nodeKinds, nodeKindsForCardsDetailLevel(level))) return level
    }
    return 'custom'
}

export function expandedFileIdsForCardsDetailLevel(
    detailLevel: ResolvedCardsDetailLevel,
    activePackage: CardsPackage | null,
    expandedFileIds: Set<string>,
): Set<string> {
    if (detailLevel !== 'symbol' || !activePackage) return expandedFileIds

    const next = new Set(expandedFileIds)
    for (const file of activePackage.files) {
        if (file.renderedSymbolCount > 0) next.add(file.id)
    }
    return next
}

export function shouldPromoteRevealToSymbolDetailLevel(selection: CardsSelection | null | undefined): boolean {
    return selection?.kind === 'symbol'
}

function sameNodeKinds(left: Record<CardsNodeKind, boolean>, right: Record<CardsNodeKind, boolean>): boolean {
    return left.container === right.container
        && left.package === right.package
        && left.file === right.file
        && left.symbol === right.symbol
        && left.portal === right.portal
}
