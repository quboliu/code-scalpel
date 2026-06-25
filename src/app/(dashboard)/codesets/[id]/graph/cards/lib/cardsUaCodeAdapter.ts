import {
    buildUaCardsModel,
    type CardsGraphModel,
    type CardsStructuralFeature,
    type CardsStructuralInput,
} from './cardsModel'
import {
    parseCardsUaCodeGraph,
    parseCardsUaDependencyEdges,
    parseCardsUaDiagnostics,
} from './cardsUaGraphGuards'
import { CARDS_UA_CODE_SELECTION_REASONS } from './cardsUaGraphTypes'
import type {
    CardsUaCodeEdge,
    CardsUaCodeGraph,
    CardsUaCodeMeta,
    CardsUaCodeNode,
    CardsUaCodeRole,
    CardsUaCodeSelectionReason,
    CardsUaDependencyEdge,
    CardsUaProjectMeta,
} from './cardsUaGraphTypes'

export type CardsUaCodeAdapterDiagnosticCode =
    | 'invalid_graph'
    | 'duplicate_node'
    | 'unanchored_symbol'
    | 'dangling_edge'
    | 'self_loop_edge'

export type CardsUaCodeAdapterDiagnostic = {
    code: CardsUaCodeAdapterDiagnosticCode
    message: string
    nodeId?: string
    edgeType?: string
    source?: string
    target?: string
    missingEndpoint?: 'source' | 'target' | 'both'
}

export type CardsUaCodeAdapterResult = {
    model: CardsGraphModel | null
    diagnostics: CardsUaCodeAdapterDiagnostic[]
}

// adaptCardsUaCodeGraph converts a UA-shaped CodeGraph into the structural
// CardsGraphModel. Rather than fork a second model builder (which would diverge
// from the map-GeoJSON path and risk losing functionality), it projects the
// validated CodeGraph onto the neutral CardsStructuralInput and reuses the single
// canonical buildUaCardsModel. buildUaCardsModel reads feature.properties only
// (never geometry), so search/export/path/tour all consume the exact same
// CardsGraphModel as the map-GeoJSON path — parity by construction.
export async function adaptCardsUaCodeGraph(value: unknown): Promise<CardsUaCodeAdapterResult> {
    const graph = parseCardsUaCodeGraph(value)
    if (!graph) {
        return {
            model: null,
            diagnostics: [{
                code: 'invalid_graph',
                message: 'Input is not a valid UA code graph.',
            }],
        }
    }

    const diagnostics: CardsUaCodeAdapterDiagnostic[] = []
    const structural = projectCodeGraphToStructuralInput(graph, diagnostics)
    const model = await buildUaCardsModel(structural)
    return { model, diagnostics }
}

function projectCodeGraphToStructuralInput(
    graph: CardsUaCodeGraph,
    diagnostics: CardsUaCodeAdapterDiagnostic[],
): CardsStructuralInput {
    const features: CardsStructuralFeature[] = []
    const roleById = new Map<string, CardsUaCodeRole>()
    const seenNodeIds = new Set<string>()

    for (const node of sortedCodeNodes(graph.nodes)) {
        if (seenNodeIds.has(node.id)) {
            diagnostics.push({
                code: 'duplicate_node',
                message: `Duplicate UA code node skipped: ${node.id}.`,
                nodeId: node.id,
            })
            continue
        }
        seenNodeIds.add(node.id)

        const meta = readCodeMeta(node)
        const role = meta.role ?? roleFromType(node.type)
        roleById.set(node.id, role)

        if (role === 'package') {
            features.push(districtFeature(node, meta))
        } else if (role === 'file') {
            features.push(buildingFeature(node, meta))
        } else {
            const fileId = meta.fileId?.trim()
            if (!fileId) {
                diagnostics.push({
                    code: 'unanchored_symbol',
                    message: `UA code symbol "${node.id}" has no fileId and was dropped from the structural view.`,
                    nodeId: node.id,
                })
                roleById.delete(node.id)
                continue
            }
            features.push(symbolFeature(node, meta, fileId))
        }
    }

    let relIndex = 0
    for (const edge of graph.edges) {
        const sourceRole = roleById.get(edge.source)
        const targetRole = roleById.get(edge.target)
        if (sourceRole === undefined || targetRole === undefined) {
            const hasSource = sourceRole !== undefined
            const hasTarget = targetRole !== undefined
            diagnostics.push({
                code: 'dangling_edge',
                message: `UA code edge skipped because ${missingEndpointLabel(hasSource, hasTarget)} endpoint is missing.`,
                edgeType: edge.type,
                source: edge.source,
                target: edge.target,
                missingEndpoint: missingEndpoint(hasSource, hasTarget),
            })
            continue
        }
        // Hierarchy is carried structurally (symbol.fileId / file.packageId), so
        // only symbol<->symbol relationships become relations. Package/file level
        // relationships are aggregated by buildUaCardsModel from symbol membership.
        if (sourceRole !== 'symbol' || targetRole !== 'symbol') continue
        if (edge.source === edge.target) {
            diagnostics.push({
                code: 'self_loop_edge',
                message: `UA code self-loop edge skipped: ${edge.source}.`,
                edgeType: edge.type,
                source: edge.source,
                target: edge.target,
            })
            continue
        }
        features.push(relEdgeFeature(edge, relIndex++))
    }

    // IMPORTS are aggregated by the backend into package->package dependency edges.
    // They are NOT symbol relations: project them onto their own neutral
    // `kind:'dependencyEdge'` features (endpoints are clean packageIds = layer names),
    // never into the symbol-relation `relEdge` channel.
    const dependencyEdges = parseCardsUaDependencyEdges(graph)
    dependencyEdges.forEach((dependency, index) => {
        features.push(dependencyEdgeFeature(dependency, index))
    })

    return {
        features,
        properties: {
            project: projectMeta(graph.project),
            // Bounded-projection diagnostics flow to buildUaCardsModel, which raises a
            // "sampled view" issue (-> WarningBanner) when truncated.
            diagnostics: parseCardsUaDiagnostics(graph),
        },
    }
}

function districtFeature(node: CardsUaCodeNode, meta: CardsUaCodeMeta): CardsStructuralFeature {
    // Group by the backend-normalized packageId (repo-relative path, or the shared
    // "External" group), NOT the raw package node id: node.id is the original
    // "pkg:<import-path>" whose first '/'-segment is garbage, and it must match the
    // packageId buildingFeature emits for member files so districts and buildings
    // aggregate into the same package. Falls back to the root layer to stay
    // consistent with buildingFeature when packageId is somehow absent.
    const properties: Record<string, unknown> = {
        kind: 'district',
        packageId: meta.packageId?.trim() || '(root)',
        name: node.name,
        // Prefer the explicit native fileCount; fall back to the legacy degree proxy.
        fileCount: meta.fileCount ?? meta.degree ?? 0,
    }
    // Pass through the backend family colour + real structural metrics so package
    // cards stop showing a single fallback colour and a constant 100% cohesion.
    assignDefined(properties, 'color', meta.color)
    assignDefined(properties, 'spread', meta.spread)
    assignDefined(properties, 'cohesion', meta.cohesion)
    assignDefined(properties, 'symbolCount', meta.symbolCount)
    assignDefined(properties, 'internalEdges', meta.internalEdges)
    assignDefined(properties, 'externalEdges', meta.externalEdges)
    assignDefined(properties, 'selectionReason', meta.selectionReason)
    return propertiesFeature(`pkg:${node.id}`, properties)
}

function buildingFeature(node: CardsUaCodeNode, meta: CardsUaCodeMeta): CardsStructuralFeature {
    const properties: Record<string, unknown> = {
        kind: 'building',
        fileId: node.id,
        packageId: meta.packageId?.trim() || '(root)',
        name: node.name,
    }
    assignDefined(properties, 'color', meta.color)
    assignDefined(properties, 'symbolCount', meta.symbolCount)
    assignDefined(properties, 'selectionReason', meta.selectionReason)
    return propertiesFeature(`file:${node.id}`, properties)
}

function symbolFeature(node: CardsUaCodeNode, meta: CardsUaCodeMeta, fileId: string): CardsStructuralFeature {
    const [startLine, endLine] = node.lineRange ?? []
    const properties: Record<string, unknown> = {
        kind: 'symbol',
        symbolId: node.id,
        fileId,
        name: node.name,
        // CodeMeta.originalType is the Neo4j label (Function/Method/Class/...),
        // which is exactly what the Cards symbol palette keys on.
        symbolKind: meta.originalType?.trim() || 'Symbol',
        loc: meta.loc ?? 0,
        // Native projection computes displayDegree in-memory over the default relation
        // types; prefer it over the raw global degree for the "links" metric and sort.
        degree: meta.displayDegree ?? meta.degree ?? 0,
    }
    if (typeof startLine === 'number') properties.startLine = startLine
    if (typeof endLine === 'number') properties.endLine = endLine
    // Structural node metadata: tags and languageNotes from UA native CodeGraph node.
    // Only written when non-empty to avoid polluting GeoJSON for nodes without this data.
    if (node.tags.length > 0) properties.tags = node.tags
    if (node.languageNotes) properties.languageNotes = node.languageNotes
    assignDefined(properties, 'color', meta.color)
    assignDefined(properties, 'selectionReason', meta.selectionReason)
    return propertiesFeature(`sym:${node.id}`, properties)
}

function relEdgeFeature(edge: CardsUaCodeEdge, index: number): CardsStructuralFeature {
    return propertiesFeature(`code-rel:${index}:${edge.source}->${edge.target}`, {
        kind: 'relEdge',
        relType: edge.type,
        source: edge.source,
        target: edge.target,
    })
}

function dependencyEdgeFeature(dependency: CardsUaDependencyEdge, index: number): CardsStructuralFeature {
    return propertiesFeature(`code-dep:${index}:${dependency.source}->${dependency.target}`, {
        kind: 'dependencyEdge',
        sourceRole: dependency.sourceRole,
        targetRole: dependency.targetRole,
        source: dependency.source,
        target: dependency.target,
        relType: dependency.relType,
        count: dependency.count,
    })
}

function assignDefined(properties: Record<string, unknown>, key: string, value: unknown): void {
    if (value !== undefined) properties[key] = value
}

function propertiesFeature(id: string, properties: Record<string, unknown>): CardsStructuralFeature {
    // A kind-tagged property bag — the only payload the structural builder reads.
    // No geometry is emitted: buildUaCardsModel recomputes every position with
    // ELK / d3-force, so any geometry would be dead weight.
    return { id, properties }
}

function projectMeta(project: CardsUaProjectMeta): Record<string, unknown> {
    return {
        name: project.name,
        description: project.description,
        languages: project.languages,
        frameworks: project.frameworks,
        analyzedAt: project.analyzedAt,
        gitCommitHash: project.gitCommitHash,
    }
}

function readCodeMeta(node: CardsUaCodeNode): CardsUaCodeMeta {
    const raw = node.codeMeta
    if (!raw || typeof raw !== 'object') return {}
    const meta = raw as Record<string, unknown>
    return {
        role: isCodeRole(meta.role) ? meta.role : undefined,
        packageId: optionalString(meta.packageId),
        fileId: optionalString(meta.fileId),
        loc: optionalNumber(meta.loc),
        degree: optionalNumber(meta.degree),
        originalType: optionalString(meta.originalType),
        qualifiedName: optionalString(meta.qualifiedName),
        sourceId: optionalString(meta.sourceId),
        // ---- native CodeGraph display projection (additive) ----
        selectionReason: optionalSelectionReason(meta.selectionReason),
        color: optionalString(meta.color),
        displayDegree: optionalNumber(meta.displayDegree),
        symbolCount: optionalNumber(meta.symbolCount),
        fileCount: optionalNumber(meta.fileCount),
        internalEdges: optionalNumber(meta.internalEdges),
        externalEdges: optionalNumber(meta.externalEdges),
        spread: optionalNumber(meta.spread),
        cohesion: optionalNumber(meta.cohesion),
    }
}

function roleFromType(type: CardsUaCodeNode['type']): CardsUaCodeRole {
    if (type === 'module') return 'package'
    if (type === 'file') return 'file'
    return 'symbol'
}

function sortedCodeNodes(nodes: CardsUaCodeNode[]): CardsUaCodeNode[] {
    const roleOrder: Record<CardsUaCodeRole, number> = { package: 0, file: 1, symbol: 2 }
    return nodes.slice().sort((a, b) => {
        const roleA = readCodeMeta(a).role ?? roleFromType(a.type)
        const roleB = readCodeMeta(b).role ?? roleFromType(b.type)
        return roleOrder[roleA] - roleOrder[roleB]
            || a.name.localeCompare(b.name)
            || a.id.localeCompare(b.id)
    })
}

function isCodeRole(value: unknown): value is CardsUaCodeRole {
    return value === 'package' || value === 'file' || value === 'symbol'
}

function optionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function optionalNumber(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function optionalSelectionReason(value: unknown): CardsUaCodeSelectionReason | undefined {
    return typeof value === 'string' && (CARDS_UA_CODE_SELECTION_REASONS as readonly string[]).includes(value)
        ? value as CardsUaCodeSelectionReason
        : undefined
}

function missingEndpoint(hasSource: boolean, hasTarget: boolean): 'source' | 'target' | 'both' {
    if (!hasSource && !hasTarget) return 'both'
    return hasSource ? 'target' : 'source'
}

function missingEndpointLabel(hasSource: boolean, hasTarget: boolean): string {
    const missing = missingEndpoint(hasSource, hasTarget)
    return missing === 'both' ? 'source and target' : missing
}
