import type { CardsLocale } from './locales'
import { packageCohesion, type CardsFlowNode, type CardsNodeData, type CardsSelection } from './cardsModel'
import type { NodeLocalizationOptions } from './cardsViewTypes'
import { normalizeSourcePath } from './cardsViewUtils'

export function localizedNodeData(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    locale: CardsLocale,
    options: NodeLocalizationOptions = {},
): CardsNodeData {
    if (selection?.kind === 'layer') {
        const layer = selection.layer
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.layer,
            detail: `${layer.packageCount} ${locale.common.packages} · ${layer.fileCount} ${locale.common.files}`,
            metric: `${layer.symbolCount} ${locale.common.symbols}`,
            mutedMetric: locale.common.clickToExplore,
        }
    }
    if (selection?.kind === 'package') {
        const pkg = selection.pkg
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.package,
            detail: `${pkg.files.length} ${locale.common.files} · ${pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}`,
            metric: `${packageCohesion(pkg.spread)}% ${locale.panel.packageCohesion}`,
            mutedMetric: `${Math.round(pkg.spread * 100)}% ${locale.panel.spread}`,
        }
    }
    if (selection?.kind === 'file') {
        const file = selection.file
        const containerHint = options.isPackageDetail && file.renderedSymbolCount > 0
            ? `${file.renderedSymbolCount} ${locale.common.symbols} · ${options.isExpanded ? locale.common.clickToCollapse : locale.common.clickToExpand}`
            : null
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.file,
            metric: `${file.symbolCount} ${locale.common.symbols}`,
            mutedMetric: containerHint ?? (file.hiddenSymbolCount > 0 ? `+${file.hiddenSymbolCount} ${locale.panel.aggregated}` : `${file.loc} LOC`),
        }
    }
    if (selection?.kind === 'symbol') {
        const symbol = selection.symbol
        return {
            ...node.data,
            detail: normalizeSourcePath(symbol.fileId),
            metric: `${symbol.degree} ${locale.common.links}`,
            mutedMetric: `${symbol.loc} LOC`,
        }
    }
    if (node.id.startsWith('portal:')) {
        const isLayerPortal = node.data.kind === 'portal' || node.id.startsWith('portal:layer:')
        return {
            ...node.data,
            eyebrow: isLayerPortal ? locale.nodeKinds.portal : locale.nodeKinds.package,
            detail: isLayerPortal ? locale.common.connectedLayer : locale.common.connectedPackage,
            metric: isLayerPortal && typeof node.data.connectionCount === 'number'
                ? `${node.data.connectionCount} ${locale.common.links}`
                : node.data.metric,
            mutedMetric: locale.common.portal,
        }
    }
    if (node.data.kind === 'container') {
        const childCount = typeof node.data.childCount === 'number' ? node.data.childCount : 0
        const strategy = node.data.containerStrategy === 'community' ? locale.common.community : locale.common.folder
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.container,
            detail: `${childCount} ${locale.common.packages}`,
            metric: `${childCount} ${locale.common.packages}`,
            mutedMetric: strategy,
        }
    }
    return node.data
}
