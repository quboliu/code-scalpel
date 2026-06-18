import {
    packageCohesion,
    type CardsFile,
    type CardsGraphModel,
    type CardsPackage,
    type CardsRelation,
    type CardsSelection,
    type CardsSymbol,
} from './cardsModel'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'
import { cardsComplexityForSelection } from './cardsVisibleGraph'

const MAX_CHILDREN = 30
const MAX_CONNECTED = 30
const MAX_RELATIONS = 40

type ExplainNode = {
    id: string
    nodeId: string
    type: string
    label: string
    path?: string
    summary: string
}

export function buildCardsExplainPrompt(model: CardsGraphModel, selection: CardsSelection, locale: CardsLocale): string {
    const context = buildExplainContext(model, selection, locale)
    const lines: string[] = []

    lines.push(`# ${locale.explainContext.title}: ${context.target.label}`)
    lines.push('')
    lines.push(`**${locale.explainContext.type}:** ${context.target.type}`)
    lines.push(`**${locale.explainContext.complexity}:** ${context.complexity}`)
    if (context.target.path) lines.push(`**${locale.explainContext.path}:** \`${context.target.path}\``)
    lines.push('')
    lines.push(`**${locale.explainContext.summary}:** ${context.target.summary}`)
    lines.push('')

    if (context.metrics.length > 0) {
        lines.push(`## ${locale.explainContext.metrics}`)
        for (const metric of context.metrics) {
            lines.push(`- **${metric.label}:** ${metric.value}`)
        }
        lines.push('')
    }

    if (context.children.length > 0) {
        lines.push(`## ${locale.explainContext.internalComponents}`)
        for (const child of context.children.slice(0, MAX_CHILDREN)) {
            lines.push(`- **${child.label}** (${child.type}): ${child.summary}`)
            if (child.path) lines.push(`  - ${locale.explainContext.path}: \`${child.path}\``)
        }
        appendLimitHint(lines, context.children.length, MAX_CHILDREN, locale)
        lines.push('')
    }

    if (context.connected.length > 0) {
        lines.push(`## ${locale.explainContext.connectedComponents}`)
        for (const node of context.connected.slice(0, MAX_CONNECTED)) {
            lines.push(`- **${node.label}** (${node.type}): ${node.summary}`)
            if (node.path) lines.push(`  - ${locale.explainContext.path}: \`${node.path}\``)
        }
        appendLimitHint(lines, context.connected.length, MAX_CONNECTED, locale)
        lines.push('')
    }

    lines.push(`## ${locale.explainContext.relationships}`)
    if (context.relations.length === 0) {
        lines.push(locale.explainContext.noRelationships)
    } else {
        for (const relation of context.relations.slice(0, MAX_RELATIONS)) {
            const source = endpointLabel(model, relation.source)
            const target = endpointLabel(model, relation.target)
            lines.push(`- ${source.label} --[${relation.relType}]--> ${target.label}`)
            lines.push(`  - ${locale.explainContext.entityPath}: ${source.path ?? relation.source} -> ${target.path ?? relation.target}`)
            if (relation.scope) lines.push(`  - ${locale.panel.scope}: ${relation.scope}`)
            if (relation.aggregated) lines.push(`  - ${locale.explainContext.aggregated}`)
        }
        appendLimitHint(lines, context.relations.length, MAX_RELATIONS, locale)
    }
    lines.push('')

    lines.push(`## ${locale.explainContext.instructionsTitle}`)
    for (const instruction of locale.explainContext.instructions) {
        lines.push(`- ${instruction}`)
    }
    lines.push('')

    return lines.join('\n')
}

function buildExplainContext(model: CardsGraphModel, selection: CardsSelection, locale: CardsLocale): {
    target: ExplainNode
    complexity: string
    metrics: Array<{ label: string; value: string | number }>
    children: ExplainNode[]
    connected: ExplainNode[]
    relations: CardsRelation[]
} {
    const target = explainNodeForSelection(selection, locale)
    const children = childNodesForSelection(selection, locale)
    const seedNodeIds = new Set([selection.nodeId, ...children.map((child) => child.nodeId)])
    const seedSymbolIds = symbolIdsForSelection(selection)
    const relations = relationsForSeeds(model.relations, seedNodeIds, seedSymbolIds)
    const connected = connectedNodesForRelations(model, relations, seedNodeIds, seedSymbolIds, locale)

    return {
        target,
        complexity: locale.complexities[cardsComplexityForSelection(selection, selection.nodeId)],
        metrics: metricsForSelection(selection, locale),
        children,
        connected,
        relations,
    }
}

function explainNodeForSelection(selection: CardsSelection, locale: CardsLocale): ExplainNode {
    if (selection.kind === 'layer') {
        return {
            id: selection.layer.id,
            nodeId: selection.nodeId,
            type: locale.nodeKinds.layer,
            label: selection.layer.title,
            summary: `${selection.layer.packageCount} ${locale.common.packages}${locale.common.listSeparator}${selection.layer.fileCount} ${locale.common.files}${locale.common.listSeparator}${selection.layer.symbolCount} ${locale.common.symbols}${locale.common.sentenceEnd}`,
        }
    }
    if (selection.kind === 'package') {
        return {
            id: selection.pkg.id,
            nodeId: selection.nodeId,
            type: locale.nodeKinds.package,
            label: selection.pkg.title,
            path: selection.pkg.id,
            summary: `${selection.pkg.files.length} ${locale.common.files}${locale.common.listSeparator}${selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}${locale.common.listSeparator}${packageCohesion(selection.pkg.spread)}% ${locale.panel.packageCohesion}${locale.common.sentenceEnd}`,
        }
    }
    if (selection.kind === 'file') {
        return fileExplainNode(selection.file, locale)
    }
    return symbolExplainNode(selection.symbol, selection.file, locale)
}

function childNodesForSelection(selection: CardsSelection, locale: CardsLocale): ExplainNode[] {
    if (selection.kind === 'layer') return selection.layer.packages.map((pkg) => packageExplainNode(pkg, locale))
    if (selection.kind === 'package') return selection.pkg.files.map((file) => fileExplainNode(file, locale))
    if (selection.kind === 'file') return selection.file.symbols.map((symbol) => symbolExplainNode(symbol, selection.file, locale))
    return []
}

function metricsForSelection(selection: CardsSelection, locale: CardsLocale): Array<{ label: string; value: string | number }> {
    if (selection.kind === 'layer') {
        return [
            { label: locale.common.packages, value: selection.layer.packageCount },
            { label: locale.panel.fileCount, value: selection.layer.fileCount },
            { label: locale.panel.symbolCount, value: selection.layer.symbolCount },
        ]
    }
    if (selection.kind === 'package') {
        return [
            { label: locale.panel.packageCohesion, value: `${packageCohesion(selection.pkg.spread)}%` },
            { label: locale.panel.fileCount, value: selection.pkg.files.length },
            { label: locale.panel.symbolCount, value: selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0) },
            { label: locale.panel.islandCount, value: selection.pkg.islandCount },
            { label: locale.panel.spread, value: `${Math.round(selection.pkg.spread * 100)}%` },
        ]
    }
    if (selection.kind === 'file') {
        return [
            { label: locale.panel.symbolCount, value: selection.file.symbolCount },
            { label: locale.panel.rendered, value: selection.file.renderedSymbolCount },
            { label: locale.panel.aggregated, value: selection.file.hiddenSymbolCount },
            { label: locale.panel.loc, value: selection.file.loc },
        ]
    }
    return [
        { label: locale.panel.degree, value: selection.symbol.degree },
        { label: locale.panel.loc, value: selection.symbol.loc },
        { label: locale.panel.incoming, value: selection.symbol.incoming.length },
        { label: locale.panel.outgoing, value: selection.symbol.outgoing.length },
    ]
}

function symbolIdsForSelection(selection: CardsSelection): Set<string> {
    if (selection.kind === 'symbol') return new Set([selection.symbol.id])
    if (selection.kind === 'file') return new Set(selection.file.symbols.map((symbol) => symbol.id))
    if (selection.kind === 'package') return new Set(selection.pkg.files.flatMap((file) => file.symbols.map((symbol) => symbol.id)))
    return new Set(selection.layer.packages.flatMap((pkg) => pkg.files.flatMap((file) => file.symbols.map((symbol) => symbol.id))))
}

function relationsForSeeds(relations: CardsRelation[], seedNodeIds: Set<string>, seedSymbolIds: Set<string>): CardsRelation[] {
    return relations.filter((relation) => (
        seedNodeIds.has(relation.sourceNodeId) ||
        seedNodeIds.has(relation.targetNodeId) ||
        seedSymbolIds.has(relation.source) ||
        seedSymbolIds.has(relation.target)
    ))
}

function connectedNodesForRelations(
    model: CardsGraphModel,
    relations: CardsRelation[],
    seedNodeIds: Set<string>,
    seedSymbolIds: Set<string>,
    locale: CardsLocale,
): ExplainNode[] {
    const connected = new Map<string, ExplainNode>()
    for (const relation of relations) {
        maybeAddEndpoint(model, connected, relation.source, relation.sourceNodeId, seedNodeIds, seedSymbolIds, locale)
        maybeAddEndpoint(model, connected, relation.target, relation.targetNodeId, seedNodeIds, seedSymbolIds, locale)
    }
    return Array.from(connected.values()).sort((a, b) => a.label.localeCompare(b.label))
}

function maybeAddEndpoint(
    model: CardsGraphModel,
    connected: Map<string, ExplainNode>,
    symbolId: string,
    nodeId: string,
    seedNodeIds: Set<string>,
    seedSymbolIds: Set<string>,
    locale: CardsLocale,
): void {
    if (seedNodeIds.has(nodeId) || seedSymbolIds.has(symbolId)) return
    const selection = model.nodeToSelection.get(nodeId)
    const symbol = model.symbols.find((candidate) => candidate.id === symbolId)
    const file = symbol ? model.files.find((candidate) => candidate.id === symbol.fileId) : undefined
    const key = selection?.nodeId ?? symbol?.id ?? nodeId
    if (connected.has(key)) return
    if (selection) {
        connected.set(key, explainNodeForSelection(selection, locale))
    } else if (symbol) {
        connected.set(key, symbolExplainNode(symbol, file, locale))
    }
}

function packageExplainNode(pkg: CardsPackage, locale: CardsLocale): ExplainNode {
    return {
        id: pkg.id,
        nodeId: pkg.nodeId,
        type: locale.nodeKinds.package,
        label: pkg.title,
        path: pkg.id,
        summary: `${pkg.files.length} ${locale.common.files}${locale.common.listSeparator}${pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}${locale.common.sentenceEnd}`,
    }
}

function fileExplainNode(file: CardsFile, locale: CardsLocale): ExplainNode {
    return {
        id: file.id,
        nodeId: file.nodeId,
        type: locale.nodeKinds.file,
        label: file.name,
        path: normalizeSourcePath(file.id),
        summary: `${file.symbolCount} ${locale.common.symbols}${locale.common.listSeparator}${file.loc} ${locale.panel.loc}${locale.common.sentenceEnd}`,
    }
}

function symbolExplainNode(symbol: CardsSymbol, file: CardsFile | undefined, locale: CardsLocale): ExplainNode {
    const lineRange = symbol.startLine ? `${symbol.startLine}-${symbol.endLine ?? symbol.startLine}` : ''
    const path = file ? normalizeSourcePath(file.id) : normalizeSourcePath(symbol.fileId)
    return {
        id: symbol.id,
        nodeId: symbol.nodeId,
        type: symbol.kind || locale.nodeKinds.symbol,
        label: symbol.name,
        path: lineRange ? `${path}:${lineRange}` : path,
        summary: `${symbol.degree} ${locale.panel.degree}${locale.common.listSeparator}${symbol.loc} ${locale.panel.loc}${locale.common.sentenceEnd}`,
    }
}

function endpointLabel(model: CardsGraphModel, symbolId: string): { label: string; path?: string } {
    const symbol = model.symbols.find((candidate) => candidate.id === symbolId)
    if (!symbol) return { label: symbolId }
    const file = model.files.find((candidate) => candidate.id === symbol.fileId)
    const path = file ? normalizeSourcePath(file.id) : normalizeSourcePath(symbol.fileId)
    const line = symbol.startLine ? `:${symbol.startLine}` : ''
    return {
        label: `${symbol.name} (${file?.name ?? path})`,
        path: `${path}${line}`,
    }
}

function appendLimitHint(lines: string[], total: number, limit: number, locale: CardsLocale): void {
    if (total <= limit) return
    lines.push(`- ${locale.explainContext.truncated.replace('{count}', String(total - limit))}`)
}
