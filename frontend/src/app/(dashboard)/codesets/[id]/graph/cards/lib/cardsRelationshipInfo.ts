import {
    type CardsFile,
    type CardsFlowEdge,
    type CardsGraphModel,
    type CardsLayer,
    type CardsPackage,
    type CardsRelation,
    type CardsSelection,
    type CardsSymbol,
} from './cardsModel'
import { normalizeSourcePath } from './cardsViewUtils'
import { selectionLabel } from './cardsVisibleGraph'
import type { CardsLocale } from './locales'

export type CardsRelationshipDirection = 'outgoing' | 'incoming' | 'internal'

export type CardsRelationshipMetric = {
    label: string
    value: string | number
}

export type CardsRelationshipRow = {
    id: string
    dedupeKey: string
    sourceNodeId: string
    targetNodeId: string
    relatedNodeId: string
    relatedEntity?: string
    relatedLabel: string
    relatedKind: string
    direction: CardsRelationshipDirection
    arrow: string
    relType: string
    directionLabel: string
    scope?: string
    aggregated: boolean
    explanation: string
    entityPath?: string
    count?: number
}

export type CardsRelationshipGroup = {
    id: string
    directionLabel: string
    relType: string
    rows: CardsRelationshipRow[]
}

export type CardsRelationshipInfo = {
    rows: CardsRelationshipRow[]
    groups: CardsRelationshipGroup[]
    metrics: CardsRelationshipMetric[]
    counts: {
        total: number
        outgoing: number
        incoming: number
        internal: number
        coupling: number
    }
}

export const MAX_RELATIONSHIP_ROWS = 12

type RelationshipSeed = {
    nodeIds: Set<string>
    entityIds: Set<string>
}

type RelationshipIndexes = {
    symbolsById: Map<string, CardsSymbol>
    filesById: Map<string, CardsFile>
    packagesById: Map<string, CardsPackage>
    layersById: Map<string, CardsLayer>
}

export function buildCardsRelationshipInfo(
    selection: CardsSelection,
    model: CardsGraphModel,
    locale: CardsLocale,
): CardsRelationshipInfo {
    const seed = relationshipSeedForSelection(selection)
    const indexes = relationshipIndexes(model)
    const rowsByKey = new Map<string, CardsRelationshipRow>()

    for (const relation of model.relations) {
        addRelationshipRow(rowsByKey, relationshipRowFromRelation(relation, seed, model, indexes, locale))
    }

    for (const edge of collectDependencyEdges(model)) {
        addRelationshipRow(rowsByKey, relationshipRowFromEdge(edge, seed, model, indexes, locale))
    }

    const rows = Array.from(rowsByKey.values()).sort(compareRelationshipRows)
    const counts = relationshipCounts(rows, seed)
    return {
        rows,
        groups: groupRelationshipRows(rows.slice(0, MAX_RELATIONSHIP_ROWS)),
        metrics: relationshipMetrics(selection, counts, locale),
        counts,
    }
}

function relationshipRowFromRelation(
    relation: CardsRelation,
    seed: RelationshipSeed,
    model: CardsGraphModel,
    indexes: RelationshipIndexes,
    locale: CardsLocale,
): CardsRelationshipRow | null {
    const sourceOwned = relationshipEndpointOwned(relation.sourceNodeId, relation.source, seed)
    const targetOwned = relationshipEndpointOwned(relation.targetNodeId, relation.target, seed)
    if (!sourceOwned && !targetOwned) return null

    const direction = relationshipDirection(sourceOwned, targetOwned)
    const relatedNodeId = direction === 'incoming' ? relation.sourceNodeId : relation.targetNodeId
    const relatedEntity = direction === 'incoming' ? relation.source : relation.target
    return createRelationshipRow({
        id: relation.id,
        sourceNodeId: relation.sourceNodeId,
        targetNodeId: relation.targetNodeId,
        sourceEntity: relation.source,
        targetEntity: relation.target,
        relatedNodeId,
        relatedEntity,
        direction,
        relType: relation.relType,
        scope: relation.scope,
        aggregated: relation.aggregated,
        model,
        indexes,
        locale,
    })
}

function relationshipRowFromEdge(
    edge: CardsFlowEdge,
    seed: RelationshipSeed,
    model: CardsGraphModel,
    indexes: RelationshipIndexes,
    locale: CardsLocale,
): CardsRelationshipRow | null {
    if (edge.data?.kind === 'hierarchy') return null
    const sourceEntity = typeof edge.data?.sourceEntity === 'string' ? edge.data.sourceEntity : edge.source
    const targetEntity = typeof edge.data?.targetEntity === 'string' ? edge.data.targetEntity : edge.target
    const sourceOwned = relationshipEndpointOwned(edge.source, sourceEntity, seed)
    const targetOwned = relationshipEndpointOwned(edge.target, targetEntity, seed)
    if (!sourceOwned && !targetOwned) return null

    const direction = relationshipDirection(sourceOwned, targetOwned)
    const relatedNodeId = direction === 'incoming' ? edge.source : edge.target
    const relatedEntity = direction === 'incoming' ? sourceEntity : targetEntity
    return createRelationshipRow({
        id: edge.id,
        sourceNodeId: edge.source,
        targetNodeId: edge.target,
        sourceEntity,
        targetEntity,
        relatedNodeId,
        relatedEntity,
        direction,
        relType: edge.data?.relType || locale.panel.relations,
        scope: edge.data?.scope,
        aggregated: edge.data?.kind === 'aggregated' || edge.data?.kind === 'dependency',
        count: typeof edge.data?.count === 'number' ? edge.data.count : undefined,
        model,
        indexes,
        locale,
    })
}

function createRelationshipRow({
    id,
    sourceNodeId,
    targetNodeId,
    sourceEntity,
    targetEntity,
    relatedNodeId,
    relatedEntity,
    direction,
    relType,
    scope,
    aggregated,
    count,
    model,
    indexes,
    locale,
}: {
    id: string
    sourceNodeId: string
    targetNodeId: string
    sourceEntity: string
    targetEntity: string
    relatedNodeId: string
    relatedEntity?: string
    direction: CardsRelationshipDirection
    relType: string
    scope?: string
    aggregated: boolean
    count?: number
    model: CardsGraphModel
    indexes: RelationshipIndexes
    locale: CardsLocale
}): CardsRelationshipRow {
    const clickableRelatedNodeId = clickableNodeId(relatedNodeId, relatedEntity, model, indexes)
    const sourceLabel = endpointLabel(sourceNodeId, sourceEntity, model, indexes)
    const targetLabel = endpointLabel(targetNodeId, targetEntity, model, indexes)
    const entityPath = entityPathFor(sourceEntity, targetEntity, sourceLabel, targetLabel, indexes)
    return {
        id,
        dedupeKey: [
            sourceNodeId,
            targetNodeId,
            compactEntity(sourceEntity),
            compactEntity(targetEntity),
            relType,
            aggregated ? 'aggregated' : 'direct',
        ].join('|'),
        sourceNodeId,
        targetNodeId,
        relatedNodeId: clickableRelatedNodeId,
        relatedEntity,
        relatedLabel: endpointLabel(relatedNodeId, relatedEntity, model, indexes),
        relatedKind: relatedKindLabel(clickableRelatedNodeId, relatedEntity, model, indexes, locale),
        direction,
        arrow: directionArrow(direction),
        relType,
        directionLabel: directionLabel(direction, locale),
        scope,
        aggregated,
        count,
        explanation: `${sourceLabel} -> ${targetLabel} · ${relType}`,
        entityPath,
    }
}

function relationshipSeedForSelection(selection: CardsSelection): RelationshipSeed {
    const seed: RelationshipSeed = { nodeIds: new Set(), entityIds: new Set() }
    if (selection.kind === 'layer') {
        addLayerToSeed(seed, selection.layer)
    } else if (selection.kind === 'package') {
        addPackageToSeed(seed, selection.pkg)
    } else if (selection.kind === 'file') {
        addFileToSeed(seed, selection.file)
    } else {
        addSymbolToSeed(seed, selection.symbol)
    }
    addId(seed.nodeIds, selection.nodeId)
    addId(seed.entityIds, selection.id)
    return seed
}

function addLayerToSeed(seed: RelationshipSeed, layer: CardsLayer): void {
    addId(seed.nodeIds, layer.nodeId)
    addId(seed.entityIds, layer.id)
    for (const pkg of layer.packages) addPackageToSeed(seed, pkg)
}

function addPackageToSeed(seed: RelationshipSeed, pkg: CardsPackage): void {
    addId(seed.nodeIds, pkg.nodeId)
    addId(seed.entityIds, pkg.id)
    for (const file of pkg.files) addFileToSeed(seed, file)
}

function addFileToSeed(seed: RelationshipSeed, file: CardsFile): void {
    addId(seed.nodeIds, file.nodeId)
    addId(seed.entityIds, file.id)
    for (const symbol of file.symbols) addSymbolToSeed(seed, symbol)
}

function addSymbolToSeed(seed: RelationshipSeed, symbol: CardsSymbol): void {
    addId(seed.nodeIds, symbol.nodeId)
    addId(seed.entityIds, symbol.id)
}

function addId(set: Set<string>, value: string | undefined): void {
    if (!value) return
    set.add(value)
    for (const candidate of entityCandidates(value)) set.add(candidate)
}

function relationshipIndexes(model: CardsGraphModel): RelationshipIndexes {
    return {
        symbolsById: new Map(model.symbols.map((symbol) => [symbol.id, symbol])),
        filesById: new Map(model.files.map((file) => [file.id, file])),
        packagesById: new Map(model.packages.map((pkg) => [pkg.id, pkg])),
        layersById: new Map(model.layers.map((layer) => [layer.id, layer])),
    }
}

function collectDependencyEdges(model: CardsGraphModel): CardsFlowEdge[] {
    const edgesById = new Map<string, CardsFlowEdge>()
    const slices = [
        { edges: model.overviewEdges },
        ...Array.from(model.packageOverviewByLayer.values()),
        ...Array.from(model.detailByPackage.values()),
    ]
    for (const slice of slices) {
        for (const edge of slice.edges) {
            if (edge.data?.kind !== 'dependency') continue
            edgesById.set(edge.id, edge)
        }
    }
    return Array.from(edgesById.values())
}

function addRelationshipRow(rowsByKey: Map<string, CardsRelationshipRow>, row: CardsRelationshipRow | null): void {
    if (!row) return
    if (!rowsByKey.has(row.dedupeKey)) rowsByKey.set(row.dedupeKey, row)
}

function relationshipEndpointOwned(nodeId: string | undefined, entity: string | undefined, seed: RelationshipSeed): boolean {
    if (nodeId && idMatches(nodeId, seed.nodeIds)) return true
    return !!entity && (idMatches(entity, seed.entityIds) || idMatches(entity, seed.nodeIds))
}

function idMatches(value: string, ids: Set<string>): boolean {
    if (ids.has(value)) return true
    return entityCandidates(value).some((candidate) => ids.has(candidate))
}

function entityCandidates(value: string): string[] {
    const candidates = [value]
    for (const prefix of ['file:', 'symbol:', 'sym:', 'pkg:', 'layer:', 'portal:layer:', 'portal:']) {
        if (value.startsWith(prefix)) candidates.push(value.slice(prefix.length))
    }
    return candidates.filter(Boolean)
}

function relationshipDirection(sourceOwned: boolean, targetOwned: boolean): CardsRelationshipDirection {
    if (sourceOwned && targetOwned) return 'internal'
    return sourceOwned ? 'outgoing' : 'incoming'
}

function directionArrow(direction: CardsRelationshipDirection): string {
    if (direction === 'incoming') return '<-'
    if (direction === 'internal') return '<->'
    return '->'
}

function directionLabel(direction: CardsRelationshipDirection, locale: CardsLocale): string {
    if (direction === 'incoming') return locale.panel.incoming
    if (direction === 'internal') return locale.panel.internal
    return locale.panel.outgoing
}

function endpointLabel(
    nodeId: string,
    entity: string | undefined,
    model: CardsGraphModel,
    indexes: RelationshipIndexes,
): string {
    const symbol = entity ? resolveSymbol(entity, indexes) : undefined
    if (symbol) return symbol.name
    const file = entity ? resolveFile(entity, indexes) : undefined
    if (file) return file.name
    const pkg = entity ? resolvePackage(entity, indexes) : undefined
    if (pkg) return pkg.title
    const layer = entity ? resolveLayer(entity, indexes) : undefined
    if (layer) return layer.title

    const resolvedNodeId = clickableNodeId(nodeId, entity, model, indexes)
    const selection = model.nodeToSelection.get(resolvedNodeId)
    if (selection) return selectionLabel(selection)
    return compactEntity(entity || nodeId)
}

function relatedKindLabel(
    nodeId: string,
    entity: string | undefined,
    model: CardsGraphModel,
    indexes: RelationshipIndexes,
    locale: CardsLocale,
): string {
    const symbol = entity ? resolveSymbol(entity, indexes) : undefined
    if (symbol) return symbol.kind || locale.nodeKinds.symbol
    if (entity && resolveFile(entity, indexes)) return locale.nodeKinds.file
    if (entity && resolvePackage(entity, indexes)) return locale.nodeKinds.package
    if (entity && resolveLayer(entity, indexes)) return locale.nodeKinds.layer

    const selection = model.nodeToSelection.get(nodeId)
    if (selection) return selectionKindLabel(selection, locale)
    if (nodeId.startsWith('portal:')) return locale.common.portal
    if (nodeId.startsWith('pkg:')) return locale.nodeKinds.package
    if (nodeId.startsWith('file:')) return locale.nodeKinds.file
    if (nodeId.startsWith('symbol:') || nodeId.startsWith('sym:')) return locale.nodeKinds.symbol
    return locale.common.nodes
}

function clickableNodeId(
    nodeId: string,
    entity: string | undefined,
    model: CardsGraphModel,
    indexes: RelationshipIndexes,
): string {
    if (model.nodeToSelection.has(nodeId)) return nodeId
    if (nodeId.startsWith('portal:layer:')) {
        const layerId = nodeId.slice('portal:layer:'.length)
        const layer = model.layers.find((item) => item.id === layerId)
        if (layer) return layer.nodeId
    }
    if (nodeId.startsWith('portal:')) {
        const packageId = nodeId.slice('portal:'.length)
        const pkg = model.packages.find((item) => item.id === packageId)
        if (pkg) return pkg.nodeId
    }

    const symbol = entity ? resolveSymbol(entity, indexes) : undefined
    if (symbol && model.nodeToSelection.has(symbol.nodeId)) return symbol.nodeId
    const file = symbol ? indexes.filesById.get(symbol.fileId) : entity ? resolveFile(entity, indexes) : undefined
    if (file && model.nodeToSelection.has(file.nodeId)) return file.nodeId
    const pkg = entity ? resolvePackage(entity, indexes) : undefined
    if (pkg && model.nodeToSelection.has(pkg.nodeId)) return pkg.nodeId
    const layer = entity ? resolveLayer(entity, indexes) : undefined
    if (layer && model.nodeToSelection.has(layer.nodeId)) return layer.nodeId
    return nodeId
}

function resolveSymbol(entity: string, indexes: RelationshipIndexes): CardsSymbol | undefined {
    for (const candidate of entityCandidates(entity)) {
        const symbol = indexes.symbolsById.get(candidate)
        if (symbol) return symbol
    }
    return undefined
}

function resolveFile(entity: string, indexes: RelationshipIndexes): CardsFile | undefined {
    for (const candidate of entityCandidates(entity)) {
        const file = indexes.filesById.get(candidate)
        if (file) return file
    }
    return undefined
}

function resolvePackage(entity: string, indexes: RelationshipIndexes): CardsPackage | undefined {
    for (const candidate of entityCandidates(entity)) {
        const pkg = indexes.packagesById.get(candidate)
        if (pkg) return pkg
    }
    return undefined
}

function resolveLayer(entity: string, indexes: RelationshipIndexes): CardsLayer | undefined {
    for (const candidate of entityCandidates(entity)) {
        const layer = indexes.layersById.get(candidate)
        if (layer) return layer
    }
    return undefined
}

function entityPathFor(
    sourceEntity: string,
    targetEntity: string,
    sourceLabel: string,
    targetLabel: string,
    indexes: RelationshipIndexes,
): string | undefined {
    const sourcePath = entityPathLabel(sourceEntity, indexes)
    const targetPath = entityPathLabel(targetEntity, indexes)
    if (!sourcePath || !targetPath) return undefined
    const labelPath = `${sourceLabel} -> ${targetLabel}`
    const entityPath = `${sourcePath} -> ${targetPath}`
    return entityPath === labelPath ? undefined : entityPath
}

function entityPathLabel(entity: string, indexes: RelationshipIndexes): string {
    const symbol = resolveSymbol(entity, indexes)
    if (symbol) {
        const range = lineRangeText(symbol)
        return `${symbol.name} @ ${normalizeSourcePath(symbol.fileId)}${range ? ` ${range}` : ''}`
    }
    const file = resolveFile(entity, indexes)
    if (file) return normalizeSourcePath(file.id)
    const pkg = resolvePackage(entity, indexes)
    if (pkg) return pkg.title
    const layer = resolveLayer(entity, indexes)
    if (layer) return layer.title
    return compactEntity(entity)
}

function compactEntity(value: string): string {
    if (!value) return value
    if (value.startsWith('file:')) return normalizeSourcePath(value.slice('file:'.length))
    if (value.startsWith('symbol:')) return normalizeSourcePath(value.slice('symbol:'.length))
    return normalizeSourcePath(value)
}

function selectionKindLabel(selection: CardsSelection, locale: CardsLocale): string {
    if (selection.kind === 'layer') return locale.nodeKinds.layer
    if (selection.kind === 'package') return locale.nodeKinds.package
    if (selection.kind === 'file') return locale.nodeKinds.file
    return selection.symbol.kind || locale.nodeKinds.symbol
}

function relationshipCounts(rows: CardsRelationshipRow[], seed: RelationshipSeed): CardsRelationshipInfo['counts'] {
    const coupling = new Set<string>()
    let outgoing = 0
    let incoming = 0
    let internal = 0
    for (const row of rows) {
        if (row.direction === 'outgoing') outgoing += 1
        else if (row.direction === 'incoming') incoming += 1
        else internal += 1

        if (!relationshipEndpointOwned(row.relatedNodeId, row.relatedEntity, seed)) {
            coupling.add(row.relatedNodeId)
        }
    }
    return { total: rows.length, outgoing, incoming, internal, coupling: coupling.size }
}

function relationshipMetrics(
    _selection: CardsSelection,
    counts: CardsRelationshipInfo['counts'],
    locale: CardsLocale,
): CardsRelationshipMetric[] {
    const metrics: CardsRelationshipMetric[] = []
    metrics.push(
        { label: locale.panel.relations, value: counts.total },
        { label: locale.panel.outgoing, value: counts.outgoing },
        { label: locale.panel.incoming, value: counts.incoming },
    )
    if (counts.internal > 0) metrics.push({ label: locale.panel.internal, value: counts.internal })
    metrics.push({ label: locale.panel.coupling, value: counts.coupling })
    return metrics
}

function groupRelationshipRows(rows: CardsRelationshipRow[]): CardsRelationshipGroup[] {
    const groups = new Map<string, CardsRelationshipGroup>()
    for (const row of rows) {
        const id = `${row.direction}:${row.relType}`
        const group = groups.get(id)
        if (group) {
            group.rows.push(row)
            continue
        }
        groups.set(id, {
            id,
            directionLabel: row.directionLabel,
            relType: row.relType,
            rows: [row],
        })
    }
    return Array.from(groups.values())
}

function compareRelationshipRows(a: CardsRelationshipRow, b: CardsRelationshipRow): number {
    return directionRank(a.direction) - directionRank(b.direction)
        || Number(a.aggregated) - Number(b.aggregated)
        || a.relType.localeCompare(b.relType)
        || a.relatedLabel.localeCompare(b.relatedLabel)
        || a.id.localeCompare(b.id)
}

function directionRank(direction: CardsRelationshipDirection): number {
    if (direction === 'outgoing') return 0
    if (direction === 'internal') return 1
    return 2
}

function lineRangeText(symbol: CardsSymbol): string {
    if (typeof symbol.startLine !== 'number') return ''
    if (typeof symbol.endLine !== 'number' || symbol.endLine === symbol.startLine) return `L${symbol.startLine}`
    return `L${symbol.startLine}-L${symbol.endLine}`
}
