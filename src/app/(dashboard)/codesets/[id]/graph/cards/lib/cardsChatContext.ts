import type { CardsFile, CardsGraphModel, CardsPackage, CardsRelation, CardsSelection, CardsSymbol } from './cardsModel'
import type { CardsLocale } from './locales'
import type { SearchMode } from './cardsViewTypes'
import { normalizeSourcePath } from './cardsViewUtils'
import { buildSearchResults } from './cardsVisibleGraph'

const MAX_DIRECT_RESULTS = 15
const MAX_CONTEXT_NODES = 32
const MAX_CONTEXT_RELATIONS = 48

export function buildCardsChatContextPrompt(
    model: CardsGraphModel,
    query: string,
    locale: CardsLocale,
    mode: SearchMode = 'semantic',
): string {
    const context = buildCardsChatContext(model, query, locale, mode)
    return formatCardsChatContextPrompt(context, locale)
}

export function buildCardsChatContext(
    model: CardsGraphModel,
    query: string,
    locale: CardsLocale,
    mode: SearchMode = 'semantic',
) {
    const trimmedQuery = query.trim()
    const directResults = buildSearchResults(model, trimmedQuery, locale, mode, MAX_DIRECT_RESULTS)
    const directSelections = directResults
        .map((result) => result.selection)
        .filter((selection): selection is CardsSelection => !!selection)
    const relevantSelections = new Map<string, CardsSelection>()
    const directEntityIds = new Set<string>()
    const symbolsById = new Map(model.symbols.map((symbol) => [symbol.id, symbol]))
    const filesById = new Map(model.files.map((file) => [file.id, file]))
    const packagesById = new Map(model.packages.map((pkg) => [pkg.id, pkg]))

    for (const selection of directSelections) {
        addSelection(relevantSelections, selection)
        for (const entityId of selectionEntityIds(selection)) directEntityIds.add(entityId)
    }

    const relevantRelations: CardsChatRelation[] = []
    for (const relation of model.relations) {
        if (!relationTouchesEntities(relation, directEntityIds)) continue
        relevantRelations.push({
            relation,
            sourceLabel: entityLabel(relation.source, symbolsById, filesById),
            targetLabel: entityLabel(relation.target, symbolsById, filesById),
        })
        addRelationEndpointSelection(relevantSelections, relation.sourceNodeId, relation.source, model, symbolsById, filesById)
        addRelationEndpointSelection(relevantSelections, relation.targetNodeId, relation.target, model, symbolsById, filesById)
    }

    const relevantLayers = collectRelevantLayers(model, Array.from(relevantSelections.values()), packagesById, filesById)

    return {
        query: trimmedQuery,
        mode,
        directResults,
        relevantSelections: Array.from(relevantSelections.values()).slice(0, MAX_CONTEXT_NODES),
        relevantRelations: relevantRelations.slice(0, MAX_CONTEXT_RELATIONS),
        relevantLayers,
        totalRelevantSelections: relevantSelections.size,
        totalRelevantRelations: relevantRelations.length,
    }
}

type CardsChatContext = ReturnType<typeof buildCardsChatContext>
type CardsChatRelation = {
    relation: CardsRelation
    sourceLabel: string
    targetLabel: string
}

function formatCardsChatContextPrompt(context: CardsChatContext, locale: CardsLocale): string {
    const labels = locale.chatContext
    const lines: string[] = []

    lines.push(`# ${labels.title}: ${escapeMarkdown(context.query || labels.emptyQuery)}`)
    lines.push('')
    lines.push(`**${labels.searchMode}:** ${context.mode === 'semantic' ? locale.common.semantic : locale.common.fuzzy}`)
    lines.push('')

    lines.push(`## ${labels.projectSnapshot}`)
    lines.push('')
    lines.push(`- ${locale.common.packages}: ${contextStats(context, 'package')}`)
    lines.push(`- ${locale.common.files}: ${contextStats(context, 'file')}`)
    lines.push(`- ${locale.common.symbols}: ${contextStats(context, 'symbol')}`)
    lines.push(`- ${locale.common.edges}: ${context.relevantRelations.length}`)
    lines.push('')

    if (context.directResults.length > 0) {
        lines.push(`## ${labels.directMatches}`)
        for (const result of context.directResults) {
            lines.push(`- **${escapeMarkdown(result.label)}** (${escapeMarkdown(result.type)}) - ${escapeMarkdown(result.detail)} · ${result.relevance}%`)
        }
        lines.push('')
    }

    if (context.relevantLayers.length > 0) {
        lines.push(`## ${labels.relevantLayers}`)
        for (const layer of context.relevantLayers) {
            lines.push(`### ${escapeMarkdown(layer.title)}`)
            lines.push(`- ${locale.common.packages}: ${layer.packageCount}`)
            lines.push(`- ${locale.common.files}: ${layer.fileCount}`)
            lines.push(`- ${locale.common.symbols}: ${layer.symbolCount}`)
            lines.push('')
        }
    }

    if (context.relevantSelections.length > 0) {
        lines.push(`## ${labels.codeComponents}`)
        for (const selection of context.relevantSelections) {
            lines.push(...formatSelection(selection, locale))
        }
        appendOmitted(lines, context.totalRelevantSelections, context.relevantSelections.length, labels.omitted)
        lines.push('')
    }

    lines.push(`## ${labels.relationships}`)
    if (context.relevantRelations.length === 0) {
        lines.push(labels.noRelationships)
    } else {
        for (const relation of context.relevantRelations) {
            lines.push(formatRelation(relation, locale))
        }
        appendOmitted(lines, context.totalRelevantRelations, context.relevantRelations.length, labels.omitted)
    }
    lines.push('')

    lines.push(`## ${labels.instructionsTitle}`)
    for (const instruction of labels.instructions) {
        lines.push(`- ${instruction}`)
    }
    lines.push('')

    return lines.join('\n')
}

function addRelationEndpointSelection(
    selections: Map<string, CardsSelection>,
    nodeId: string,
    symbolId: string,
    model: CardsGraphModel,
    symbolsById: Map<string, CardsSymbol>,
    filesById: Map<string, CardsFile>,
) {
    const direct = model.nodeToSelection.get(nodeId)
    if (direct) {
        addSelection(selections, direct)
        return
    }
    const symbol = symbolsById.get(symbolId)
    const file = symbol ? filesById.get(symbol.fileId) : undefined
    const fileSelection = file ? model.nodeToSelection.get(file.nodeId) : undefined
    if (fileSelection) addSelection(selections, fileSelection)
}

function relationTouchesEntities(relation: CardsRelation, entityIds: Set<string>): boolean {
    return entityIds.has(relation.source)
        || entityIds.has(relation.target)
        || entityIds.has(relation.sourceNodeId)
        || entityIds.has(relation.targetNodeId)
}

function selectionEntityIds(selection: CardsSelection): string[] {
    if (selection.kind === 'layer') return [selection.id, selection.nodeId]
    if (selection.kind === 'package') return [selection.id, selection.nodeId]
    if (selection.kind === 'file') return [selection.id, selection.nodeId, ...selection.file.symbols.map((symbol) => symbol.id)]
    return [selection.id, selection.nodeId, selection.symbol.id, selection.file?.id ?? '', selection.file?.nodeId ?? ''].filter(Boolean)
}

function addSelection(selections: Map<string, CardsSelection>, selection: CardsSelection) {
    if (!selections.has(selection.nodeId)) selections.set(selection.nodeId, selection)
}

function collectRelevantLayers(
    model: CardsGraphModel,
    selections: CardsSelection[],
    packagesById: Map<string, CardsPackage>,
    filesById: Map<string, CardsFile>,
) {
    const layerIds = new Set<string>()
    for (const selection of selections) {
        if (selection.kind === 'layer') {
            layerIds.add(selection.id)
        } else if (selection.kind === 'package') {
            const layer = model.layerByPackage.get(selection.pkg.id)
            if (layer) layerIds.add(layer.id)
        } else if (selection.kind === 'file') {
            const pkg = packagesById.get(selection.file.packageId)
            const layer = pkg ? model.layerByPackage.get(pkg.id) : undefined
            if (layer) layerIds.add(layer.id)
        } else {
            const file = selection.file ?? filesById.get(selection.symbol.fileId)
            const pkg = file ? packagesById.get(file.packageId) : undefined
            const layer = pkg ? model.layerByPackage.get(pkg.id) : undefined
            if (layer) layerIds.add(layer.id)
        }
    }
    return model.layers.filter((layer) => layerIds.has(layer.id))
}

function contextStats(context: CardsChatContext, kind: CardsSelection['kind']): number {
    return context.relevantSelections.filter((selection) => selection.kind === kind).length
}

function formatSelection(selection: CardsSelection, locale: CardsLocale): string[] {
    const labels = locale.chatContext
    if (selection.kind === 'layer') {
        return [
            `### ${escapeMarkdown(selection.layer.title)} (${locale.nodeKinds.layer})`,
            `- ${locale.common.packages}: ${selection.layer.packageCount}`,
            `- ${locale.common.files}: ${selection.layer.fileCount}`,
            `- ${locale.common.symbols}: ${selection.layer.symbolCount}`,
            '',
        ]
    }
    if (selection.kind === 'package') {
        return [
            `### ${escapeMarkdown(selection.pkg.title)} (${locale.nodeKinds.package})`,
            `- ${locale.common.files}: ${selection.pkg.files.length}`,
            `- ${locale.common.symbols}: ${selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)}`,
            `- ${locale.panel.packageCohesion}: ${Math.round((1 - Math.min(1, Math.max(0, selection.pkg.spread))) * 100)}%`,
            '',
        ]
    }
    if (selection.kind === 'file') {
        return [
            `### ${escapeMarkdown(selection.file.name)} (${locale.nodeKinds.file})`,
            `- ${labels.path}: \`${normalizeSourcePath(selection.file.id)}\``,
            `- ${locale.nodeKinds.package}: ${escapeMarkdown(selection.pkg?.title ?? selection.file.packageId)}`,
            `- LOC: ${selection.file.loc}`,
            `- ${locale.common.symbols}: ${selection.file.symbolCount}`,
            '',
        ]
    }
    return [
        `### ${escapeMarkdown(selection.symbol.name)} (${escapeMarkdown(selection.symbol.kind || locale.nodeKinds.symbol)})`,
        `- ${labels.path}: \`${normalizeSourcePath(selection.symbol.fileId)}\``,
        `- LOC: ${selection.symbol.loc}`,
        `- ${locale.panel.degree}: ${selection.symbol.degree}`,
        selection.symbol.startLine ? `- ${locale.panel.lineRange}: ${selection.symbol.startLine}-${selection.symbol.endLine ?? selection.symbol.startLine}` : '',
        '',
    ].filter(Boolean)
}

function formatRelation(summary: CardsChatRelation, locale: CardsLocale): string {
    const labels = locale.chatContext
    const { relation } = summary
    const base = `- ${escapeMarkdown(summary.sourceLabel)} --[${escapeMarkdown(relation.relType)}]--> ${escapeMarkdown(summary.targetLabel)}`
    const details = [
        relation.scope ? `${locale.panel.scope}: ${relation.scope}` : '',
        relation.aggregated ? labels.aggregated : '',
    ].filter(Boolean)
    return details.length > 0 ? `${base} (${details.join(locale.common.listSeparator)})` : base
}

function entityLabel(
    entityId: string,
    symbolsById: Map<string, CardsSymbol>,
    filesById: Map<string, CardsFile>,
): string {
    const symbol = symbolsById.get(entityId)
    if (symbol) {
        const file = filesById.get(symbol.fileId)
        return file ? `${symbol.name} (${normalizeSourcePath(file.id)})` : symbol.name
    }
    const file = filesById.get(entityId)
    if (file) return normalizeSourcePath(file.id)
    return entityId
}

function appendOmitted(lines: string[], total: number, rendered: number, template: string) {
    if (total > rendered) lines.push(template.replace('{count}', String(total - rendered)))
}

function escapeMarkdown(value: string): string {
    return value.replace(/([\\`*_{}[\]#+!|])/g, '\\$1')
}
