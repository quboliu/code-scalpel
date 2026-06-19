import type { CardsGraphModel } from './cardsModel'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'

export const CARDS_NAVIGATION_HISTORY_LIMIT = 50

export type CardsNavigationContext = {
    activeLayerId: string | null
    activePackageId: string | null
    selectedNodeId: string | null
}

export type CardsNodeHistoryPop = {
    nodeId: string | null
    history: string[]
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

export function pushCardsNavigationNodeHistory(
    history: string[],
    currentNodeId: string | null,
    nextNodeId: string | null,
    limit = CARDS_NAVIGATION_HISTORY_LIMIT,
): string[] {
    if (!currentNodeId || !nextNodeId || currentNodeId === nextNodeId) return history
    if (history.length > 0 && history[history.length - 1] === currentNodeId) return history
    const nextHistory = [...history, currentNodeId]
    return nextHistory.length > limit ? nextHistory.slice(nextHistory.length - limit) : nextHistory
}

export function popCardsNavigationNodeHistory(history: string[]): CardsNodeHistoryPop {
    if (history.length === 0) return { nodeId: null, history }
    return {
        nodeId: history[history.length - 1],
        history: history.slice(0, -1),
    }
}

export function jumpCardsNavigationNodeHistory(history: string[], index: number): CardsNodeHistoryPop {
    if (index < 0 || index >= history.length) return { nodeId: null, history }
    return {
        nodeId: history[index],
        history: history.slice(0, index),
    }
}

export function cardsNavigationContextForNodeId(model: CardsGraphModel, nodeId: string): CardsNavigationContext {
    const selection = model.nodeToSelection.get(nodeId)
    if (selection?.kind === 'package') {
        const layer = model.layerByPackage.get(selection.id)
        return { activeLayerId: layer?.id ?? null, activePackageId: null, selectedNodeId: nodeId }
    }
    if (selection?.kind === 'file') {
        const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : model.layerByPackage.get(selection.file.packageId)
        return { activeLayerId: layer?.id ?? null, activePackageId: selection.file.packageId, selectedNodeId: nodeId }
    }
    if (selection?.kind === 'symbol') {
        const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : selection.file ? model.layerByPackage.get(selection.file.packageId) : null
        return {
            activeLayerId: layer?.id ?? null,
            activePackageId: selection.file?.packageId ?? selection.pkg?.id ?? null,
            selectedNodeId: nodeId,
        }
    }
    return { activeLayerId: null, activePackageId: null, selectedNodeId: nodeId }
}

export function cardsNavigationContextsForNodeHistory(history: string[], model: CardsGraphModel): CardsNavigationContext[] {
    return history.map((nodeId) => cardsNavigationContextForNodeId(model, nodeId))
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
