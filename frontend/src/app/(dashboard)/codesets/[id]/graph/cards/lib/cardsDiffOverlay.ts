import type { CardsFile, CardsGraphModel, CardsLayer, CardsPackage, CardsRelation, CardsSelection, CardsSymbol } from './cardsModel'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'

export const CARDS_DIFF_FILES_STORAGE_KEY = 'code-scalpel-cards-diff-files'

export type CardsDiffOverlay = {
    changedFiles: string[]
    mappedFiles: CardsFile[]
    unmappedFiles: string[]
    changedNodeIds: Set<string>
    affectedNodeIds: Set<string>
    impactedRelationIds: Set<string>
}

export type CardsDiffToggleState = {
    hasDiff: boolean
    overlayActive: boolean
    changedCount: number
    affectedCount: number
}

type CardsDiffIndexes = {
    fileById: Map<string, CardsFile>
    packageById: Map<string, CardsPackage>
    symbolById: Map<string, CardsSymbol>
}

export function buildCardsDiffToggleState({
    diffMode,
    changedCount,
    affectedCount,
}: {
    diffMode: boolean
    changedCount: number
    affectedCount: number
}): CardsDiffToggleState {
    const hasDiff = changedCount > 0
    return {
        hasDiff,
        overlayActive: hasDiff && diffMode,
        changedCount,
        affectedCount,
    }
}

export function parseCardsDiffFilesFromSearch(search: string, storageValue?: string | null): string[] {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    const queryFiles = [
        ...params.getAll('diffFiles'),
        ...params.getAll('changedFiles'),
    ].flatMap(splitDiffFilesValue)

    const storageFiles = storageValue ? splitDiffFilesValue(storageValue) : []
    return uniqueNormalizedDiffFiles(queryFiles.length > 0 ? queryFiles : storageFiles)
}

export function parseCardsDiffFilesText(value: string): string[] {
    return uniqueNormalizedDiffFiles(splitDiffFilesValue(value))
}

export function buildCardsDiffOverlay(model: CardsGraphModel, changedFiles: string[]): CardsDiffOverlay {
    const normalizedChangedFiles = uniqueNormalizedDiffFiles(changedFiles)
    const indexes = buildDiffIndexes(model)
    const changedNodeIds = new Set<string>()
    const affectedNodeIds = new Set<string>()
    const changedSymbolIds = new Set<string>()
    const impactedRelationIds = new Set<string>()
    const mappedFiles: CardsFile[] = []
    const mappedFileIds = new Set<string>()
    const unmappedFiles: string[] = []

    for (const changedFile of normalizedChangedFiles) {
        const matches = model.files.filter((file) => diffPathMatches(file.id, changedFile))
        if (matches.length === 0) {
            unmappedFiles.push(changedFile)
            continue
        }
        for (const file of matches) {
            if (!mappedFileIds.has(file.id)) {
                mappedFileIds.add(file.id)
                mappedFiles.push(file)
            }
            markChangedFile(file, model, indexes, changedNodeIds, changedSymbolIds)
        }
    }

    for (const relation of model.relations) {
        const sourceChanged = relationEndpointIsChanged(relation.source, relation.sourceNodeId, changedSymbolIds, changedNodeIds)
        const targetChanged = relationEndpointIsChanged(relation.target, relation.targetNodeId, changedSymbolIds, changedNodeIds)
        if (!sourceChanged && !targetChanged) continue

        impactedRelationIds.add(relation.id)
        if (sourceChanged) markAffectedEndpoint(relation.target, relation.targetNodeId, model, indexes, changedNodeIds, affectedNodeIds)
        if (targetChanged) markAffectedEndpoint(relation.source, relation.sourceNodeId, model, indexes, changedNodeIds, affectedNodeIds)
    }

    changedNodeIds.forEach((nodeId) => affectedNodeIds.delete(nodeId))

    return {
        changedFiles: normalizedChangedFiles,
        mappedFiles,
        unmappedFiles,
        changedNodeIds,
        affectedNodeIds,
        impactedRelationIds,
    }
}

export function buildCardsDiffAnalysisMarkdown(
    model: CardsGraphModel,
    overlay: CardsDiffOverlay,
    locale: CardsLocale,
    generatedAt = new Date().toISOString(),
): string {
    const labels = locale.diffAnalysis
    const lines: string[] = []
    const symbolsById = new Map(model.symbols.map((symbol) => [symbol.id, symbol]))
    const filesById = new Map(model.files.map((file) => [file.id, file]))
    const changedSelections = selectionsForNodeIds(model, overlay.changedNodeIds)
    const affectedSelections = selectionsForNodeIds(model, overlay.affectedNodeIds)
    const affectedLayers = layersForSelections(model, [...changedSelections, ...affectedSelections])
    const impactedRelations = model.relations.filter((relation) => overlay.impactedRelationIds.has(relation.id))

    lines.push(`# ${labels.title}`)
    lines.push('')
    lines.push(`> ${labels.intro}`)
    lines.push('')
    lines.push(`| ${labels.metric} | ${labels.value} |`)
    lines.push('|---|---:|')
    lines.push(`| ${labels.generatedAt} | ${escapeTable(generatedAt)} |`)
    lines.push(`| ${labels.changedFiles} | ${overlay.changedFiles.length} |`)
    lines.push(`| ${labels.changedNodes} | ${overlay.changedNodeIds.size} |`)
    lines.push(`| ${labels.affectedNodes} | ${overlay.affectedNodeIds.size} |`)
    lines.push(`| ${labels.impactedRelations} | ${overlay.impactedRelationIds.size} |`)
    lines.push(`| ${labels.unmappedFiles} | ${overlay.unmappedFiles.length} |`)
    lines.push('')

    appendSelectionSection(lines, labels.changedComponents, labels.noChangedComponents, changedSelections, labels.omitted)
    appendSelectionSection(lines, labels.affectedComponents, labels.noAffectedComponents, affectedSelections, labels.omitted)

    lines.push(`## ${labels.affectedLayers}`)
    lines.push('')
    if (affectedLayers.length === 0) {
        lines.push(labels.noAffectedLayers)
    } else {
        for (const layer of affectedLayers) {
            lines.push(`- **${escapeMarkdown(layer.title)}**: ${layer.packageCount} ${locale.common.packages}, ${layer.fileCount} ${locale.common.files}, ${layer.symbolCount} ${locale.common.symbols}`)
        }
    }
    lines.push('')

    lines.push(`## ${labels.impactedRelationships}`)
    lines.push('')
    if (impactedRelations.length === 0) {
        lines.push(labels.noImpactedRelationships)
    } else {
        impactedRelations
            .sort(compareRelations)
            .slice(0, 80)
            .forEach((relation) => {
                lines.push(formatDiffRelation(relation, symbolsById, filesById))
            })
        appendOmitted(lines, impactedRelations.length, 80, labels.omitted)
    }
    lines.push('')

    if (overlay.unmappedFiles.length > 0) {
        lines.push(`## ${labels.unmappedFiles}`)
        lines.push('')
        for (const file of overlay.unmappedFiles) {
            lines.push(`- \`${escapeMarkdown(file)}\``)
        }
        lines.push('')
    }

    lines.push(`## ${labels.riskAssessment}`)
    lines.push('')
    for (const item of diffRiskAssessment(overlay, affectedLayers, labels)) {
        lines.push(`- ${item}`)
    }
    lines.push('')

    return lines.join('\n')
}

function buildDiffIndexes(model: CardsGraphModel): CardsDiffIndexes {
    return {
        fileById: new Map(model.files.map((file) => [file.id, file])),
        packageById: new Map(model.packages.map((pkg) => [pkg.id, pkg])),
        symbolById: new Map(model.symbols.map((symbol) => [symbol.id, symbol])),
    }
}

function markChangedFile(
    file: CardsFile,
    model: CardsGraphModel,
    indexes: CardsDiffIndexes,
    changedNodeIds: Set<string>,
    changedSymbolIds: Set<string>,
): void {
    addKnownNode(model, changedNodeIds, file.nodeId)

    for (const symbol of file.symbols) {
        changedSymbolIds.add(symbol.id)
        addKnownNode(model, changedNodeIds, symbol.nodeId)
    }

    const pkg = indexes.packageById.get(file.packageId)
    if (!pkg) return
    addKnownNode(model, changedNodeIds, pkg.nodeId)
    const layer = model.layerByPackage.get(pkg.id)
    if (layer) addKnownNode(model, changedNodeIds, layer.nodeId)
}

function markAffectedEndpoint(
    symbolId: string,
    projectedNodeId: string,
    model: CardsGraphModel,
    indexes: CardsDiffIndexes,
    changedNodeIds: Set<string>,
    affectedNodeIds: Set<string>,
): void {
    addAffectedNode(model, changedNodeIds, affectedNodeIds, projectedNodeId)

    const symbol = indexes.symbolById.get(symbolId)
    if (!symbol) return
    addAffectedNode(model, changedNodeIds, affectedNodeIds, symbol.nodeId)

    const file = indexes.fileById.get(symbol.fileId)
    if (!file) return
    addAffectedNode(model, changedNodeIds, affectedNodeIds, file.nodeId)

    const pkg = indexes.packageById.get(file.packageId)
    if (!pkg) return
    addAffectedNode(model, changedNodeIds, affectedNodeIds, pkg.nodeId)

    const layer = model.layerByPackage.get(pkg.id)
    if (layer) addAffectedNode(model, changedNodeIds, affectedNodeIds, layer.nodeId)
}

function relationEndpointIsChanged(
    symbolId: string,
    projectedNodeId: string,
    changedSymbolIds: Set<string>,
    changedNodeIds: Set<string>,
): boolean {
    return changedSymbolIds.has(symbolId) || changedNodeIds.has(projectedNodeId)
}

function addKnownNode(model: CardsGraphModel, nodeIds: Set<string>, nodeId: string): void {
    if (model.nodeToSelection.has(nodeId)) nodeIds.add(nodeId)
}

function addAffectedNode(
    model: CardsGraphModel,
    changedNodeIds: Set<string>,
    affectedNodeIds: Set<string>,
    nodeId: string,
): void {
    if (!model.nodeToSelection.has(nodeId) || changedNodeIds.has(nodeId)) return
    affectedNodeIds.add(nodeId)
}

function splitDiffFilesValue(value: string): string[] {
    const trimmed = value.trim()
    if (!trimmed) return []
    try {
        const parsed: unknown = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
            return parsed.filter((item): item is string => typeof item === 'string')
        }
    } catch {
        // Plain query and localStorage values are supported below.
    }
    return trimmed.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean)
}

function uniqueNormalizedDiffFiles(files: string[]): string[] {
    const seen = new Set<string>()
    const result: string[] = []
    for (const file of files) {
        const normalized = normalizeDiffPath(file)
        if (!normalized || seen.has(normalized)) continue
        seen.add(normalized)
        result.push(normalized)
    }
    return result
}

function normalizeDiffPath(path: string): string {
    let normalized = normalizeSourcePath(path.trim())
    while (normalized.startsWith('./')) normalized = normalized.slice(2)
    return normalized.replace(/^\/+/, '')
}

function diffPathMatches(fileId: string, changedFile: string): boolean {
    const filePath = normalizeDiffPath(fileId)
    const changedPath = normalizeDiffPath(changedFile)
    return filePath === changedPath
        || filePath.endsWith(`/${changedPath}`)
        || changedPath.endsWith(`/${filePath}`)
}

function selectionsForNodeIds(model: CardsGraphModel, nodeIds: Set<string>): CardsSelection[] {
    return Array.from(nodeIds)
        .map((nodeId) => model.nodeToSelection.get(nodeId))
        .filter((selection): selection is CardsSelection => Boolean(selection))
        .sort(compareSelections)
}

function layersForSelections(model: CardsGraphModel, selections: CardsSelection[]): CardsLayer[] {
    const byId = new Map<string, CardsLayer>()
    for (const selection of selections) {
        const layer = layerForSelection(model, selection)
        if (layer) byId.set(layer.id, layer)
    }
    return Array.from(byId.values()).sort((a, b) => a.title.localeCompare(b.title))
}

function layerForSelection(model: CardsGraphModel, selection: CardsSelection): CardsLayer | null {
    if (selection.kind === 'layer') return selection.layer
    if (selection.kind === 'package') return model.layerByPackage.get(selection.pkg.id) ?? null
    if (selection.kind === 'file') return model.layerByPackage.get(selection.file.packageId) ?? null
    if (selection.kind === 'symbol') {
        const packageId = selection.file?.packageId ?? selection.pkg?.id
        return packageId ? model.layerByPackage.get(packageId) ?? null : null
    }
    return null
}

function appendSelectionSection(lines: string[], title: string, empty: string, selections: CardsSelection[], omitted: string): void {
    lines.push(`## ${title}`)
    lines.push('')
    if (selections.length === 0) {
        lines.push(empty)
        lines.push('')
        return
    }
    for (const selection of selections.slice(0, 80)) {
        lines.push(formatSelection(selection))
    }
    appendOmitted(lines, selections.length, 80, omitted)
    lines.push('')
}

function formatSelection(selection: CardsSelection): string {
    if (selection.kind === 'layer') {
        return `- **${escapeMarkdown(selection.layer.title)}** (layer) — ${selection.layer.packageCount} packages, ${selection.layer.fileCount} files`
    }
    if (selection.kind === 'package') {
        return `- **${escapeMarkdown(selection.pkg.title)}** (package) — ${selection.pkg.files.length} files`
    }
    if (selection.kind === 'file') {
        return `- **${escapeMarkdown(selection.file.name)}** (file) — \`${escapeMarkdown(normalizeSourcePath(selection.file.id))}\`, ${selection.file.symbolCount} symbols`
    }
    return `- **${escapeMarkdown(selection.symbol.name)}** (${escapeMarkdown(selection.symbol.kind)}) — \`${escapeMarkdown(normalizeSourcePath(selection.symbol.fileId))}\`, ${selection.symbol.degree} links`
}

function formatDiffRelation(
    relation: CardsRelation,
    symbolsById: Map<string, CardsSymbol>,
    filesById: Map<string, CardsFile>,
): string {
    const source = symbolsById.get(relation.source)
    const target = symbolsById.get(relation.target)
    const sourceFile = source ? filesById.get(source.fileId) : undefined
    const targetFile = target ? filesById.get(target.fileId) : undefined
    const sourceLabel = source ? `${source.name} (${normalizeSourcePath(source.fileId)})` : relation.source
    const targetLabel = target ? `${target.name} (${normalizeSourcePath(target.fileId)})` : relation.target
    const scope = sourceFile && targetFile && sourceFile.id !== targetFile.id ? 'cross-file' : relation.scope
    return `- ${escapeMarkdown(sourceLabel)} --[${escapeMarkdown(relation.relType)}]--> ${escapeMarkdown(targetLabel)}${scope ? ` _${escapeMarkdown(scope)}_` : ''}`
}

function diffRiskAssessment(overlay: CardsDiffOverlay, affectedLayers: CardsLayer[], labels: CardsLocale['diffAnalysis']): string[] {
    const items: string[] = []
    if (overlay.unmappedFiles.length > 0) {
        items.push(labels.riskUnmapped.replace('{count}', String(overlay.unmappedFiles.length)))
    }
    if (affectedLayers.length > 1) {
        items.push(labels.riskCrossLayer.replace('{count}', String(affectedLayers.length)))
    }
    if (overlay.affectedNodeIds.size > 20) {
        items.push(labels.riskWide.replace('{count}', String(overlay.affectedNodeIds.size)))
    } else if (overlay.affectedNodeIds.size > 5) {
        items.push(labels.riskModerate.replace('{count}', String(overlay.affectedNodeIds.size)))
    }
    if (items.length === 0) items.push(labels.riskLow)
    return items
}

function compareSelections(a: CardsSelection, b: CardsSelection): number {
    const order = { layer: 0, package: 1, file: 2, symbol: 3 }
    return order[a.kind] - order[b.kind] || selectionName(a).localeCompare(selectionName(b))
}

function selectionName(selection: CardsSelection): string {
    if (selection.kind === 'layer') return selection.layer.title
    if (selection.kind === 'package') return selection.pkg.title
    if (selection.kind === 'file') return selection.file.id
    return selection.symbol.name
}

function compareRelations(a: CardsRelation, b: CardsRelation): number {
    return a.relType.localeCompare(b.relType) || a.source.localeCompare(b.source) || a.target.localeCompare(b.target)
}

function appendOmitted(lines: string[], total: number, limit: number, label: string): void {
    if (total > limit) lines.push(`- ... ${total - limit} ${label}`)
}

function escapeMarkdown(value: string): string {
    return value.replace(/[\\`*_{}[\]<>]/g, '\\$&')
}

function escapeTable(value: string): string {
    return escapeMarkdown(value).replace(/\|/g, '\\|')
}
