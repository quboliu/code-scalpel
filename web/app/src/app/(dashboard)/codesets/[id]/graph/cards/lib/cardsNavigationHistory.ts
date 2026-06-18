import type { CardsGraphModel } from './cardsModel'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'

export const CARDS_NAVIGATION_HISTORY_LIMIT = 50

export type CardsNavigationContext = {
    activeLayerId: string | null
    activePackageId: string | null
    selectedNodeId: string | null
}

export type CardsNavigationHistoryPop = {
    context: CardsNavigationContext | null
    history: CardsNavigationContext[]
}

export type CardsNavigationContextDescriptor = {
    title: string
    kind: string
    detail: string
    accent?: string
}

export function sameCardsNavigationContext(left: CardsNavigationContext, right: CardsNavigationContext): boolean {
    return left.activeLayerId === right.activeLayerId
        && left.activePackageId === right.activePackageId
        && left.selectedNodeId === right.selectedNodeId
}

export function pushCardsNavigationContext(
    history: CardsNavigationContext[],
    current: CardsNavigationContext,
    next: CardsNavigationContext,
    limit = CARDS_NAVIGATION_HISTORY_LIMIT,
): CardsNavigationContext[] {
    if (sameCardsNavigationContext(current, next)) return history
    if (history.length > 0 && sameCardsNavigationContext(history[history.length - 1], current)) return history
    const nextHistory = [...history, current]
    return nextHistory.length > limit ? nextHistory.slice(nextHistory.length - limit) : nextHistory
}

export function popCardsNavigationHistory(history: CardsNavigationContext[]): CardsNavigationHistoryPop {
    if (history.length === 0) return { context: null, history }
    return {
        context: history[history.length - 1],
        history: history.slice(0, -1),
    }
}

export function jumpCardsNavigationHistory(history: CardsNavigationContext[], index: number): CardsNavigationHistoryPop {
    if (index < 0 || index >= history.length) return { context: null, history }
    return {
        context: history[index],
        history: history.slice(0, index),
    }
}

export function describeCardsNavigationContext(
    context: CardsNavigationContext,
    model: CardsGraphModel,
    locale: CardsLocale,
): CardsNavigationContextDescriptor {
    if (context.selectedNodeId) {
        const selection = model.nodeToSelection.get(context.selectedNodeId)
        if (selection?.kind === 'layer') {
            return {
                title: selection.layer.title,
                kind: locale.nodeKinds.layer,
                detail: countSummary(selection.layer.packageCount, locale.common.packages, selection.layer.fileCount, locale.common.files),
                accent: selection.layer.color,
            }
        }
        if (selection?.kind === 'package') {
            return packageDescriptor(selection.pkg, locale)
        }
        if (selection?.kind === 'file') {
            return {
                title: selection.file.name,
                kind: locale.nodeKinds.file,
                detail: normalizeSourcePath(selection.file.id),
                accent: selection.file.color,
            }
        }
        if (selection?.kind === 'symbol') {
            return {
                title: selection.symbol.name,
                kind: selection.symbol.kind || locale.nodeKinds.symbol,
                detail: normalizeSourcePath(selection.file?.id ?? selection.symbol.fileId),
            }
        }
    }

    if (context.activePackageId) {
        const pkg = model.packages.find((candidate) => candidate.id === context.activePackageId)
        if (pkg) return packageDescriptor(pkg, locale)
    }

    if (context.activeLayerId) {
        const layer = model.layers.find((candidate) => candidate.id === context.activeLayerId)
        if (layer) {
            return {
                title: layer.title,
                kind: locale.nodeKinds.layer,
                detail: countSummary(layer.packageCount, locale.common.packages, layer.fileCount, locale.common.files),
                accent: layer.color,
            }
        }
    }

    return {
        title: locale.common.projectOverviewView,
        kind: locale.common.overview,
        detail: countSummary(model.stats.packages, locale.common.packages, model.stats.files, locale.common.files),
    }
}

function packageDescriptor(pkg: CardsGraphModel['packages'][number], locale: CardsLocale): CardsNavigationContextDescriptor {
    const symbolCount = pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
    return {
        title: pkg.title,
        kind: locale.nodeKinds.package,
        detail: countSummary(pkg.files.length, locale.common.files, symbolCount, locale.common.symbols),
        accent: pkg.color,
    }
}

function countSummary(leftCount: number, leftLabel: string, rightCount: number, rightLabel: string): string {
    return `${leftCount} ${leftLabel} · ${rightCount} ${rightLabel}`
}
