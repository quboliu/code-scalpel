import type { CardsFile, CardsGraphModel, CardsPackage, CardsRelation, CardsSymbol } from './cardsModel'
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

type CardsDiffIndexes = {
    fileById: Map<string, CardsFile>
    packageById: Map<string, CardsPackage>
    symbolById: Map<string, CardsSymbol>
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
