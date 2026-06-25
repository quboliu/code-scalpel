import { MarkerType, Position, type Edge, type Node } from '@xyflow/react'
import {
    forceCenter,
    forceCollide,
    forceLink,
    forceManyBody,
    forceSimulation,
    forceX,
    forceY,
    type SimulationLinkDatum,
    type SimulationNodeDatum,
} from 'd3-force'
import ELK from 'elkjs/lib/elk.bundled.js'

export type CardsNodeKind = 'package' | 'file' | 'symbol' | 'portal' | 'container'
export type CardsEdgeKind = 'hierarchy' | 'relation' | 'aggregated' | 'dependency'
export type CardsGraphIssueLevel = 'fatal' | 'dropped' | 'auto-corrected'

export type CardsGraphIssue = {
    level: CardsGraphIssueLevel
    category: string
    message: string
}

/** available/returned pair for a single role or edge type in the projection diagnostics. */
export type CardsGraphDiagnosticsCount = {
    available?: number
    returned?: number
}

/**
 * Bounded display-projection diagnostics carried through from the native CodeGraph
 * contract. When `truncated` is true the view is a sampled subset (not the full
 * structure) and buildUaCardsModel raises a "sampled view" issue for the WarningBanner.
 */
export type CardsGraphDiagnostics = {
    truncated: boolean
    budget?: {
        maxSymbolsTotal?: number
        maxSymbolsPerPackage?: number
        minSymbolsPerPackage?: number
        policyVersion?: string
    }
    totals?: {
        roles?: Record<string, CardsGraphDiagnosticsCount>
        edges?: Record<string, CardsGraphDiagnosticsCount>
    }
}

export type CardsNodeData = Record<string, unknown> & {
    kind: CardsNodeKind
    label: string
    subtitle: string
    detail: string
    accent: string
    metric: string
    mutedMetric?: string
    eyebrow?: string
    targetLayerId?: string
    targetLayerName?: string
    connectionCount?: number
    containerId?: string
    childNodeIds?: string[]
    childCount?: number
    containerStrategy?: 'folder' | 'community'
    searchHitCount?: number
    onToggleContainer?: (containerId: string) => void
    isExpanded?: boolean
    isSelected?: boolean
    isNeighbor?: boolean
    isDimmed?: boolean
    isSearchHit?: boolean
    isPathHit?: boolean
    isTourHit?: boolean
    isDiffChanged?: boolean
    isDiffAffected?: boolean
}

export type CardsEdgeData = Record<string, unknown> & {
    kind: CardsEdgeKind
    relType: string
    scope?: string
    sourceEntity: string
    targetEntity: string
    /** aggregated edge weight (relation/dependency count) — drives the edge label. */
    count?: number
}

export type CardsFlowNode = Node<CardsNodeData>
export type CardsFlowEdge = Edge<CardsEdgeData>

export type CardsRelation = {
    id: string
    source: string
    target: string
    sourceNodeId: string
    targetNodeId: string
    relType: string
    scope?: string
    aggregated: boolean
}

export type CardsSymbol = {
    id: string
    nodeId: string
    fileId: string
    name: string
    kind: string
    loc: number
    degree: number
    startLine?: number
    endLine?: number
    rendered: boolean
    incoming: CardsRelation[]
    outgoing: CardsRelation[]
    /** Structural node tags from UA native CodeGraph (absent for GeoJSON path). */
    tags?: string[]
    /** LLM-generated language-concept note from UA native CodeGraph (absent for GeoJSON path). */
    languageNotes?: string
}

export type CardsFile = {
    id: string
    nodeId: string
    name: string
    packageId: string
    color: string
    loc: number
    symbolCount: number
    renderedSymbolCount: number
    hiddenSymbolCount: number
    symbols: CardsSymbol[]
}

export type CardsPackage = {
    id: string
    nodeId: string
    title: string
    color: string
    islandCount: number
    fileCount: number
    spread: number
    /** Real structural cohesion proxy in [0,1] from the native projection; undefined on
     *  the GeoJSON path, where the package card derives cohesion from spread instead. */
    cohesion?: number
    /** Total available symbol count from the native projection (may exceed the rendered
     *  symbols when the projection is sampled); undefined on the GeoJSON path. */
    symbolCount?: number
    files: CardsFile[]
}

export type CardsLayer = {
    id: string
    nodeId: string
    title: string
    color: string
    packageCount: number
    fileCount: number
    symbolCount: number
    packages: CardsPackage[]
}

export type CardsSelection =
    | { kind: 'layer'; id: string; nodeId: string; layer: CardsLayer }
    | { kind: 'package'; id: string; nodeId: string; pkg: CardsPackage }
    | { kind: 'file'; id: string; nodeId: string; file: CardsFile; pkg?: CardsPackage }
    | { kind: 'symbol'; id: string; nodeId: string; symbol: CardsSymbol; file?: CardsFile; pkg?: CardsPackage }

export type CardsGraphStats = {
    packages: number
    files: number
    symbols: number
    renderedSymbols: number
    hiddenSymbols: number
    relations: number
    renderedRelations: number
}

export type CardsProjectMeta = {
    name?: string
    description?: string
    languages: string[]
    frameworks: string[]
    analyzedAt?: string
    gitCommitHash?: string
}

export type CardsGraphSlice = {
    nodes: CardsFlowNode[]
    edges: CardsFlowEdge[]
}

export type CardsGraphModel = {
    nodes: CardsFlowNode[]
    edges: CardsFlowEdge[]
    overviewNodes: CardsFlowNode[]
    overviewEdges: CardsFlowEdge[]
    packageOverviewByLayer: Map<string, CardsGraphSlice>
    layerByPackage: Map<string, CardsLayer>
    detailByPackage: Map<string, CardsGraphSlice>
    layers: CardsLayer[]
    packages: CardsPackage[]
    files: CardsFile[]
    symbols: CardsSymbol[]
    relations: CardsRelation[]
    nodeToSelection: Map<string, CardsSelection>
    neighborsByNode: Map<string, Set<string>>
    edgeIdsByNode: Map<string, Set<string>>
    stats: CardsGraphStats
    issues: CardsGraphIssue[]
    project?: CardsProjectMeta | null
    /** Bounded-projection diagnostics (budget/truncated/totals); null on the GeoJSON path. */
    diagnostics?: CardsGraphDiagnostics | null
}

const PACKAGE_W = 300
const PACKAGE_H = 180
const FILE_W = 220
const FILE_H = 112
const SYMBOL_W = 220
const SYMBOL_H = 104
const SYMBOLS_PER_PACKAGE_RENDER_LIMIT = 128
const DEFAULT_COLOR = '#d4a574'
const elk = new ELK()

/**
 * Neutral structural input contract for the Cards model builder.
 *
 * Historically buildUaCardsModel took the map view's MapGeoJSON (features carrying
 * geographic geometry) — a compromise written to piggyback on the map product. In
 * reality the builder reads only feature.properties (a kind-tagged property bag) and
 * the top-level project meta; it never reads geometry. This type makes the input
 * honest: a collection of property bags where geometry is NOT part of the contract.
 *
 * geometry stays declared (optional) only so real map-path GeoJSON features remain
 * structurally assignable; the builder never reads it.
 */
export type CardsStructuralFeature = {
    /** Optional stable id (mirrors GeoJSON Feature.id; used only for diagnostic labels). */
    id?: string | number
    /** Kind-tagged property bag — the only payload the builder reads. Nullable so it stays
     *  assignable from the map path's nullable GeoJSON properties. */
    properties?: Record<string, unknown> | null
    /** Geometry is not part of the structural contract; declared optional purely so
     *  map-path features stay assignable. The builder never reads it. */
    geometry?: unknown
}

/** Builder input: a collection of neutral features plus optional top-level project meta. */
export type CardsStructuralInput = {
    features: CardsStructuralFeature[]
    properties?: {
        project?: unknown
        /** Native CodeGraph bounded-projection diagnostics (budget/truncated/totals).
         *  Neutral `unknown` so the builder stays decoupled from the UA contract types;
         *  parsed defensively by parseGraphDiagnostics. */
        diagnostics?: unknown
    }
}

export async function buildUaCardsModel(data: CardsStructuralInput): Promise<CardsGraphModel> {
    const issues = createIssueCollector()
    const parsed = parseStructuralInput(data, issues.add)
    // A bounded projection that hit its budget is a *sampled* view, not the full
    // structure — surface that to the user via the WarningBanner (model.issues path).
    const diagnostics = parseGraphDiagnostics(data.properties?.diagnostics)
    if (diagnostics?.truncated) issues.add(sampledViewIssue(diagnostics))
    const renderedSymbolIds = chooseRenderedSymbols(parsed.packages)
    const nodeToSelection = new Map<string, CardsSelection>()
    const relations: CardsRelation[] = []
    const relationDedupe = new Set<string>()
    const layers = deriveLayers(parsed.packages)
    const layerByPackage = new Map<string, CardsLayer>()
    for (const layer of layers) {
        for (const pkg of layer.packages) layerByPackage.set(pkg.id, layer)
    }

    const overviewNodes = layers.map((layer) => {
        const node = layerNode(layer)
        nodeToSelection.set(layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer })
        return node
    })

    for (const raw of parsed.rawRelations) {
        const source = parsed.symbolById.get(raw.source)
        const target = parsed.symbolById.get(raw.target)
        if (!source || !target) {
            const missing = [
                !source ? `source "${raw.source}"` : '',
                !target ? `target "${raw.target}"` : '',
            ].filter(Boolean).join(' and ')
            issues.add({
                level: 'dropped',
                category: 'invalid-reference',
                message: `relEdge "${raw.id}" references missing ${missing}; relation was dropped.`,
            })
            continue
        }
        const sourceRendered = renderedSymbolIds.has(source.id)
        const targetRendered = renderedSymbolIds.has(target.id)
        const sourceFile = parsed.fileById.get(source.fileId)
        const targetFile = parsed.fileById.get(target.fileId)
        const sourceNodeId = sourceRendered ? source.nodeId : sourceFile?.nodeId
        const targetNodeId = targetRendered ? target.nodeId : targetFile?.nodeId
        if (!sourceNodeId || !targetNodeId) {
            issues.add({
                level: 'dropped',
                category: 'unprojected-relation',
                message: `relEdge "${raw.id}" could not be projected to visible Cards endpoints; relation was dropped.`,
            })
            continue
        }
        if (sourceNodeId === targetNodeId) continue

        const aggregated = !sourceRendered || !targetRendered
        const dedupeKey = `${raw.relType}|${sourceNodeId}|${targetNodeId}|${aggregated ? 'agg' : 'raw'}`
        if (relationDedupe.has(dedupeKey)) continue
        relationDedupe.add(dedupeKey)

        const relation: CardsRelation = {
            id: `rel:${dedupeKey}`,
            source: source.id,
            target: target.id,
            sourceNodeId,
            targetNodeId,
            relType: raw.relType,
            scope: raw.scope,
            aggregated,
        }
        relations.push(relation)
        source.outgoing.push(relation)
        target.incoming.push(relation)
    }

    // Overview shows layer cards. Layer<->layer edges come from two sources: symbol
    // call relations (aggregateLayerEdges) AND package->package IMPORTS dependencies
    // (aggregateDependencyLayerEdges), the latter attaching to the layer node that
    // owns each package. Dependency arrows render distinctly (blue, directional).
    const overviewEdges = [
        ...aggregateLayerEdges(relations, parsed, layerByPackage),
        ...aggregateDependencyLayerEdges(parsed.rawDependencies, layerByPackage, issues.add),
    ]
    const layoutedOverviewNodes = await layoutOverviewWithElk(overviewNodes, overviewEdges, issues.add, 'project overview')
    const packageOverviewByLayer = new Map<string, CardsGraphSlice>()
    const detailByPackage = new Map<string, CardsGraphSlice>()
    const nonOverviewEdgesForAdjacency: CardsFlowEdge[] = []

    for (const layer of layers) {
        const packageIds = new Set(layer.packages.map((pkg) => pkg.id))
        const packageNodes = layer.packages.map((pkg) => {
            const node = packageNode(pkg)
            nodeToSelection.set(pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg })
            return node
        })
        const packageEdges = aggregatePackageEdges(relations, parsed, packageIds)
        // Within a layer the package cards are rendered, so package->package IMPORTS
        // dependencies between two packages of THIS layer draw as package-level arrows.
        const dependencyPackageEdges = aggregateDependencyPackageEdges(parsed.rawDependencies, parsed, packageIds)
        const layerPortals = buildLayerPortalGraph(relations, parsed, layer, layerByPackage)
        const layerNodes = [...packageNodes, ...layerPortals.nodes]
        const layerEdges = [...packageEdges, ...dependencyPackageEdges, ...layerPortals.edges]
        const layoutedPackageNodes = await layoutOverviewWithElk(layerNodes, layerEdges, issues.add, `layer "${layer.id}"`)
        packageOverviewByLayer.set(layer.id, { nodes: layoutedPackageNodes, edges: layerEdges })
        nonOverviewEdgesForAdjacency.push(...layerEdges)
    }
    for (const pkg of parsed.packages) {
        const detail = buildPackageDetailSlice(pkg, parsed, renderedSymbolIds, relations, nodeToSelection)
        detailByPackage.set(pkg.id, detail)
        nonOverviewEdgesForAdjacency.push(...detail.edges)
    }

    const allEdges = [...overviewEdges, ...nonOverviewEdgesForAdjacency]
    const neighborsByNode = new Map<string, Set<string>>()
    const edgeIdsByNode = new Map<string, Set<string>>()
    for (const edge of allEdges) {
        addSet(neighborsByNode, edge.source, edge.target)
        addSet(neighborsByNode, edge.target, edge.source)
        addSet(edgeIdsByNode, edge.source, edge.id)
        addSet(edgeIdsByNode, edge.target, edge.id)
    }

    const renderedSymbols = Array.from(renderedSymbolIds).filter((id) => parsed.symbolById.has(id)).length
    return {
        nodes: layoutedOverviewNodes,
        edges: overviewEdges,
        overviewNodes: layoutedOverviewNodes,
        overviewEdges,
        packageOverviewByLayer,
        layerByPackage,
        detailByPackage,
        layers,
        packages: parsed.packages,
        files: parsed.files,
        symbols: parsed.symbols,
        relations,
        nodeToSelection,
        neighborsByNode,
        edgeIdsByNode,
        stats: {
            packages: parsed.packages.length,
            files: parsed.files.length,
            symbols: parsed.symbols.length,
            renderedSymbols,
            hiddenSymbols: Math.max(0, parsed.symbols.length - renderedSymbols),
            relations: parsed.rawRelations.length,
            renderedRelations: relations.length,
        },
        issues: issues.items(),
        project: parseProjectMeta(data.properties?.project),
        diagnostics: diagnostics ?? null,
    }
}

type ParsedDependency = {
    source: string
    target: string
    sourceRole: string
    targetRole: string
    relType: string
    count: number
}

type ParsedGraph = {
    packages: CardsPackage[]
    files: CardsFile[]
    symbols: CardsSymbol[]
    packageById: Map<string, CardsPackage>
    fileById: Map<string, CardsFile>
    symbolById: Map<string, CardsSymbol>
    rawRelations: Array<{ id: string; source: string; target: string; relType: string; scope?: string }>
    /** package->package IMPORTS dependencies (endpoints are clean packageIds = layer names). */
    rawDependencies: ParsedDependency[]
}

type PackageItem = { type: 'file'; file: CardsFile } | { type: 'symbol'; symbol: CardsSymbol }
type AddCardsGraphIssue = (issue: CardsGraphIssue) => void

function parseStructuralInput(data: CardsStructuralInput, addIssue: AddCardsGraphIssue): ParsedGraph {
    const packageById = new Map<string, CardsPackage>()
    const fileById = new Map<string, CardsFile>()
    const symbolById = new Map<string, CardsSymbol>()
    const rawRelations: Array<{ id: string; source: string; target: string; relType: string; scope?: string }> = []
    const rawDependencies: ParsedDependency[] = []
    const buildingFileIds = new Set<string>()

    for (const feature of data.features) {
        const props = feature.properties as Record<string, unknown> | undefined
        if (!props) continue
        const kind = strProp(props, 'kind')
        if (kind === 'district') {
            const id = strProp(props, 'packageId')
            if (!id) {
                addIssue({
                    level: 'dropped',
                    category: 'invalid-package',
                    message: `district feature "${featureLabel(feature)}" has no packageId; package island was ignored.`,
                })
                continue
            }
            const current = packageById.get(id)
            packageById.set(id, {
                id,
                nodeId: packageNodeId(id),
                title: id,
                color: current?.color || strProp(props, 'color') || DEFAULT_COLOR,
                islandCount: Math.max(current?.islandCount ?? 0, numProp(props, 'islandCount', 1)),
                fileCount: Math.max(current?.fileCount ?? 0, numProp(props, 'fileCount', 0)),
                spread: Math.max(current?.spread ?? 0, numProp(props, 'spread', 0)),
                // Real structural metrics from the native projection (undefined on GeoJSON).
                cohesion: optionalNumProp(props, 'cohesion') ?? current?.cohesion,
                symbolCount: optionalNumProp(props, 'symbolCount') ?? current?.symbolCount,
                files: current?.files ?? [],
            })
        } else if (kind === 'building') {
            const id = strProp(props, 'fileId')
            if (!id) {
                addIssue({
                    level: 'dropped',
                    category: 'invalid-file',
                    message: `building feature "${featureLabel(feature)}" has no fileId; file card was ignored.`,
                })
                continue
            }
            buildingFileIds.add(id)
            const packageId = strProp(props, 'packageId') || '(root)'
            const file: CardsFile = fileById.get(id) ?? {
                id,
                nodeId: fileNodeId(id),
                name: strProp(props, 'name') || baseNameClient(id),
                packageId,
                color: strProp(props, 'color') || DEFAULT_COLOR,
                loc: 0,
                symbolCount: 0,
                renderedSymbolCount: 0,
                hiddenSymbolCount: 0,
                symbols: [],
            }
            file.name = strProp(props, 'name') || file.name
            file.packageId = packageId
            file.color = strProp(props, 'color') || file.color
            fileById.set(id, file)
            ensurePackage(packageById, packageId, file.color)
        } else if (kind === 'symbol') {
            const id = strProp(props, 'symbolId')
            const fileId = strProp(props, 'fileId')
            if (!id || !fileId) {
                addIssue({
                    level: 'dropped',
                    category: 'invalid-symbol',
                    message: `symbol feature "${featureLabel(feature)}" is missing symbolId or fileId; symbol was ignored.`,
                })
                continue
            }
            if (symbolById.has(id)) {
                addIssue({
                    level: 'dropped',
                    category: 'duplicate-symbol',
                    message: `symbol "${id}" appears more than once; duplicate symbol was ignored.`,
                })
                continue
            }
            const symbol: CardsSymbol = {
                id,
                nodeId: symbolNodeId(id),
                fileId,
                name: strProp(props, 'name') || id,
                kind: strProp(props, 'symbolKind') || 'Symbol',
                loc: numProp(props, 'loc', 0),
                degree: numProp(props, 'degree', 0),
                startLine: optionalNumProp(props, 'startLine'),
                endLine: optionalNumProp(props, 'endLine'),
                rendered: false,
                incoming: [],
                outgoing: [],
                tags: strArrayProp(props, 'tags'),
                languageNotes: optionalStrProp(props, 'languageNotes'),
            }
            symbolById.set(id, symbol)
            const file = fileById.get(fileId) ?? {
                id: fileId,
                nodeId: fileNodeId(fileId),
                name: baseNameClient(fileId),
                packageId: '(root)',
                color: DEFAULT_COLOR,
                loc: 0,
                symbolCount: 0,
                renderedSymbolCount: 0,
                hiddenSymbolCount: 0,
                symbols: [],
            }
            file.symbols.push(symbol)
            file.symbolCount += 1
            file.loc += symbol.loc
            fileById.set(fileId, file)
            ensurePackage(packageById, file.packageId, file.color)
        } else if (kind === 'relEdge') {
            const source = strProp(props, 'source')
            const target = strProp(props, 'target')
            const relType = strProp(props, 'relType')
            if (source && target && relType) {
                rawRelations.push({ id: featureLabel(feature), source, target, relType, scope: strProp(props, 'scope') })
            } else {
                addIssue({
                    level: 'dropped',
                    category: 'invalid-relation',
                    message: `relEdge feature "${featureLabel(feature)}" is missing source, target, or relType; relation was ignored.`,
                })
            }
        } else if (kind === 'dependencyEdge') {
            // package->package IMPORTS dependency: endpoints are clean packageIds, kept
            // out of the symbol-relation channel and aggregated to layer/package arrows.
            const source = strProp(props, 'source')
            const target = strProp(props, 'target')
            const relType = strProp(props, 'relType')
            if (source && target && relType) {
                rawDependencies.push({
                    source,
                    target,
                    sourceRole: strProp(props, 'sourceRole') || 'package',
                    targetRole: strProp(props, 'targetRole') || 'package',
                    relType,
                    count: numProp(props, 'count', 1),
                })
            } else {
                addIssue({
                    level: 'dropped',
                    category: 'invalid-dependency',
                    message: `dependencyEdge feature "${featureLabel(feature)}" is missing source, target, or relType; dependency was ignored.`,
                })
            }
        }
    }

    for (const file of Array.from(fileById.values())) {
        if (!buildingFileIds.has(file.id)) {
            addIssue({
                level: 'auto-corrected',
                category: 'missing-file-building',
                message: `file "${file.id}" has symbols but no building feature; a fallback file card was created.`,
            })
        }
        file.symbols.sort(compareSymbols)
        const pkg = ensurePackage(packageById, file.packageId || '(root)', file.color)
        if (!pkg.files.some((f) => f.id === file.id)) pkg.files.push(file)
    }
    for (const pkg of Array.from(packageById.values())) {
        pkg.files.sort((a, b) => a.id.localeCompare(b.id))
        pkg.fileCount = Math.max(pkg.fileCount, pkg.files.length)
    }

    const packages = Array.from(packageById.values()).sort((a, b) => b.files.length - a.files.length || a.id.localeCompare(b.id))
    const files = Array.from(fileById.values()).sort((a, b) => a.id.localeCompare(b.id))
    const symbols = Array.from(symbolById.values()).sort(compareSymbols)
    return { packages, files, symbols, packageById, fileById, symbolById, rawRelations, rawDependencies }
}

function parseProjectMeta(value: unknown): CardsProjectMeta | null {
    if (!isRecord(value)) return null
    const project: CardsProjectMeta = {
        languages: cleanStringArray(value.languages),
        frameworks: cleanStringArray(value.frameworks),
    }
    project.name = cleanOptionalString(value.name)
    project.description = cleanOptionalString(value.description)
    project.analyzedAt = cleanOptionalString(value.analyzedAt)
    project.gitCommitHash = cleanOptionalString(value.gitCommitHash)
    if (
        !project.name
        && !project.description
        && project.languages.length === 0
        && project.frameworks.length === 0
        && !project.analyzedAt
        && !project.gitCommitHash
    ) {
        return null
    }
    return project
}

function cleanOptionalString(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
}

function cleanStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) return []
    const seen = new Set<string>()
    const result: string[] = []
    for (const item of value) {
        const cleaned = cleanOptionalString(item)
        if (!cleaned || seen.has(cleaned)) continue
        seen.add(cleaned)
        result.push(cleaned)
    }
    return result
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function buildPackageItems(pkg: CardsPackage, renderedSymbolIds: Set<string>): PackageItem[] {
    const items: PackageItem[] = []
    for (const file of pkg.files) {
        items.push({ type: 'file', file })
        for (const symbol of file.symbols) {
            if (renderedSymbolIds.has(symbol.id)) items.push({ type: 'symbol', symbol })
        }
    }
    return items.length > 0 ? items : pkg.files.map((file) => ({ type: 'file', file }))
}

function chooseRenderedSymbols(packages: CardsPackage[]): Set<string> {
    const result = new Set<string>()
    for (const pkg of packages) {
        const symbols = pkg.files.flatMap((f) => f.symbols)
        const sorted = [...symbols].sort(compareSymbols)
        const limit = Math.min(sorted.length, SYMBOLS_PER_PACKAGE_RENDER_LIMIT)
        for (let i = 0; i < limit; i++) result.add(sorted[i].id)
    }
    return result
}

function compareSymbols(a: CardsSymbol, b: CardsSymbol): number {
    return b.degree - a.degree || b.loc - a.loc || (a.startLine ?? 0) - (b.startLine ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
}

function ensurePackage(packageById: Map<string, CardsPackage>, id: string, color?: string): CardsPackage {
    const existing = packageById.get(id)
    if (existing) return existing
    const pkg: CardsPackage = {
        id,
        nodeId: packageNodeId(id),
        title: id,
        color: color || DEFAULT_COLOR,
        islandCount: 1,
        fileCount: 0,
        spread: 0,
        files: [],
    }
    packageById.set(id, pkg)
    return pkg
}

function packageNode(pkg: CardsPackage): CardsFlowNode {
    return {
        id: pkg.nodeId,
        type: 'package-card',
        position: { x: 0, y: 0 },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 0,
        style: { width: PACKAGE_W, height: PACKAGE_H },
        data: {
            kind: 'package',
            label: shortPackageName(pkg.title),
            subtitle: pkg.title,
            detail: `${pkg.files.length} files · ${packageSymbolCount(pkg)} symbols`,
            accent: pkg.color,
            metric: `${packageCohesionPct(pkg)}% cohesion`,
            mutedMetric: `${Math.round(pkg.spread * 100)}% spread`,
        },
    }
}

/** Real cohesion from the native projection when present; otherwise derive from spread. */
function packageCohesionPct(pkg: CardsPackage): number {
    if (typeof pkg.cohesion === 'number' && Number.isFinite(pkg.cohesion)) {
        return Math.max(0, Math.min(100, Math.round(pkg.cohesion * 100)))
    }
    return packageCohesion(pkg.spread)
}

/** True available symbol count from the native projection when present (may exceed
 *  rendered symbols under sampling); otherwise sum the rendered file symbol counts. */
function packageSymbolCount(pkg: CardsPackage): number {
    if (typeof pkg.symbolCount === 'number' && Number.isFinite(pkg.symbolCount)) return pkg.symbolCount
    return pkg.files.reduce((sum, f) => sum + f.symbolCount, 0)
}

function layerNode(layer: CardsLayer): CardsFlowNode {
    return {
        id: layer.nodeId,
        type: 'package-card',
        position: { x: 0, y: 0 },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 0,
        style: { width: PACKAGE_W, height: PACKAGE_H },
        data: {
            kind: 'package',
            eyebrow: 'Layer',
            label: layer.title,
            subtitle: layer.id,
            detail: `${layer.packageCount} packages · ${layer.fileCount} files`,
            accent: layer.color,
            metric: `${layer.symbolCount} symbols`,
            mutedMetric: 'Click to explore',
        },
    }
}

function portalLayerNode(layer: CardsLayer, connectionCount: number): CardsFlowNode {
    return {
        id: portalLayerNodeId(layer.id),
        type: 'portal-card',
        position: { x: 0, y: 0 },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 1,
        style: { width: 220, height: 120 },
        data: {
            kind: 'portal',
            eyebrow: 'Portal',
            label: layer.title,
            subtitle: layer.id,
            detail: 'Connected layer',
            accent: layer.color || DEFAULT_COLOR,
            metric: `${connectionCount} connections`,
            mutedMetric: 'Click to open',
            targetLayerId: layer.id,
            targetLayerName: layer.title,
            connectionCount,
        },
    }
}

function fileNode(file: CardsFile, pkg: CardsPackage): CardsFlowNode {
    return {
        id: file.nodeId,
        type: 'file-card',
        position: { x: 0, y: 0 },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 2,
        style: { width: FILE_W, height: FILE_H },
        data: {
            kind: 'file',
            label: file.name,
            subtitle: file.id,
            detail: pkg.title,
            accent: file.color || pkg.color,
            metric: `${file.symbolCount} symbols`,
            mutedMetric: file.hiddenSymbolCount > 0 ? `+${file.hiddenSymbolCount} aggregated` : `${file.loc} LOC`,
        },
    }
}

function symbolNode(symbol: CardsSymbol): CardsFlowNode {
    return {
        id: symbol.nodeId,
        type: 'symbol-card',
        position: { x: 0, y: 0 },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 3,
        style: { width: SYMBOL_W, height: SYMBOL_H },
        data: {
            kind: 'symbol',
            label: symbol.name,
            subtitle: symbol.kind || 'Symbol',
            detail: symbol.fileId,
            accent: symbolColor(symbol.kind),
            metric: `${symbol.degree} links`,
            mutedMetric: `${symbol.loc} LOC`,
        },
    }
}

function deriveLayers(packages: CardsPackage[]): CardsLayer[] {
    const byId = new Map<string, CardsLayer>()
    for (const pkg of packages) {
        const id = layerIdForPackage(pkg.id)
        const current = byId.get(id) ?? {
            id,
            nodeId: layerNodeId(id),
            title: id,
            color: pkg.color || DEFAULT_COLOR,
            packageCount: 0,
            fileCount: 0,
            symbolCount: 0,
            packages: [],
        }
        current.packages.push(pkg)
        current.packageCount += 1
        current.fileCount += pkg.files.length
        current.symbolCount += pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
        byId.set(id, current)
    }
    return Array.from(byId.values()).sort((a, b) => b.fileCount - a.fileCount || a.id.localeCompare(b.id))
}

function layerIdForPackage(packageId: string): string {
    const parts = packageId.split('/').filter(Boolean)
    if (parts.length === 0) return 'Other'
    const segment = parts[0]
    return segment
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
}

function buildPackageDetailSlice(
    pkg: CardsPackage,
    parsed: ParsedGraph,
    renderedSymbolIds: Set<string>,
    relations: CardsRelation[],
    nodeToSelection: Map<string, CardsSelection>,
): CardsGraphSlice {
    const nodes: CardsFlowNode[] = []
    const edges: CardsFlowEdge[] = []
    const communityByNode = new Map<string, number>()
    const localNodeIds = new Set<string>()

    pkg.files.forEach((file, fileIndex) => {
        const renderedSymbols = file.symbols.filter((symbol) => renderedSymbolIds.has(symbol.id))
        file.renderedSymbolCount = renderedSymbols.length
        file.hiddenSymbolCount = Math.max(0, file.symbolCount - file.renderedSymbolCount)
        const fNode = fileNode(file, pkg)
        nodes.push(fNode)
        localNodeIds.add(fNode.id)
        communityByNode.set(fNode.id, fileIndex)
        nodeToSelection.set(file.nodeId, { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg })

        for (const symbol of renderedSymbols) {
            symbol.rendered = true
            const sNode = symbolNode(symbol)
            nodes.push(sNode)
            localNodeIds.add(sNode.id)
            communityByNode.set(sNode.id, fileIndex)
            nodeToSelection.set(symbol.nodeId, { kind: 'symbol', id: symbol.id, nodeId: symbol.nodeId, symbol, file, pkg })
            edges.push(hierarchyEdge(`file-symbol:${file.id}:${symbol.id}`, file.nodeId, symbol.nodeId, 'symbol'))
        }
    })

    for (const relation of relations) {
        if (localNodeIds.has(relation.sourceNodeId) && localNodeIds.has(relation.targetNodeId)) {
            edges.push(relationEdge(relation))
            continue
        }
        const source = parsed.symbolById.get(relation.source)
        const target = parsed.symbolById.get(relation.target)
        const sourceFile = source ? parsed.fileById.get(source.fileId) : undefined
        const targetFile = target ? parsed.fileById.get(target.fileId) : undefined
        if (sourceFile?.packageId === pkg.id && targetFile && localNodeIds.has(sourceFile.nodeId)) {
            const portal = portalPackageNode(parsed.packageById.get(targetFile.packageId), targetFile.packageId)
            if (!localNodeIds.has(portal.id)) {
                nodes.push(portal)
                localNodeIds.add(portal.id)
                communityByNode.set(portal.id, communityByNode.size)
            }
            const localSourceNodeId = localNodeIds.has(relation.sourceNodeId) ? relation.sourceNodeId : sourceFile.nodeId
            edges.push(portalRelationEdge(relation, localSourceNodeId, portal.id))
        } else if (targetFile?.packageId === pkg.id && sourceFile && localNodeIds.has(targetFile.nodeId)) {
            const portal = portalPackageNode(parsed.packageById.get(sourceFile.packageId), sourceFile.packageId)
            if (!localNodeIds.has(portal.id)) {
                nodes.push(portal)
                localNodeIds.add(portal.id)
                communityByNode.set(portal.id, communityByNode.size)
            }
            const localTargetNodeId = localNodeIds.has(relation.targetNodeId) ? relation.targetNodeId : targetFile.nodeId
            edges.push(portalRelationEdge(relation, portal.id, localTargetNodeId))
        }
    }

    return {
        nodes: layoutCardsWithForce(nodes, edges, communityByNode),
        edges,
    }
}

function aggregateLayerEdges(
    relations: CardsRelation[],
    parsed: ParsedGraph,
    layerByPackage: Map<string, CardsLayer>,
): CardsFlowEdge[] {
    const buckets = new Map<string, { source: CardsLayer; target: CardsLayer; count: number; relTypes: Set<string> }>()
    for (const relation of relations) {
        const sourceSymbol = parsed.symbolById.get(relation.source)
        const targetSymbol = parsed.symbolById.get(relation.target)
        const sourceFile = sourceSymbol ? parsed.fileById.get(sourceSymbol.fileId) : undefined
        const targetFile = targetSymbol ? parsed.fileById.get(targetSymbol.fileId) : undefined
        if (!sourceFile || !targetFile) continue
        const sourceLayer = layerByPackage.get(sourceFile.packageId)
        const targetLayer = layerByPackage.get(targetFile.packageId)
        if (!sourceLayer || !targetLayer || sourceLayer.id === targetLayer.id) continue
        const [edgeSource, edgeTarget] = sourceLayer.id < targetLayer.id ? [sourceLayer, targetLayer] : [targetLayer, sourceLayer]
        const key = `${edgeSource.id.length}:${edgeSource.id}\u0000${edgeTarget.id}`
        const existing = buckets.get(key)
        if (existing) {
            existing.count += 1
            existing.relTypes.add(relation.relType)
        } else {
            buckets.set(key, { source: edgeSource, target: edgeTarget, count: 1, relTypes: new Set([relation.relType]) })
        }
    }
    return Array.from(buckets.values()).sort((a, b) => b.count - a.count).slice(0, 6).map((bucket, index) => ({
        id: `layer-rel:${index}:${bucket.source.id}->${bucket.target.id}`,
        source: bucket.source.nodeId,
        target: bucket.target.nodeId,
        label: String(bucket.count),
        data: {
            kind: 'aggregated',
            relType: Array.from(bucket.relTypes).join(', '),
            sourceEntity: bucket.source.id,
            targetEntity: bucket.target.id,
        },
        style: {
            stroke: 'rgba(212,165,116,0.42)',
            strokeWidth: Math.min(1 + Math.log2(bucket.count + 1), 5),
        },
        labelStyle: { fill: '#a39787', fontSize: 11, fontWeight: 600 },
    }))
}

function aggregatePackageEdges(relations: CardsRelation[], parsed: ParsedGraph, packageFilter?: Set<string>): CardsFlowEdge[] {
    const buckets = new Map<string, { source: CardsPackage; target: CardsPackage; count: number; relTypes: Set<string> }>()
    for (const relation of relations) {
        const source = parsed.symbolById.get(relation.source)
        const target = parsed.symbolById.get(relation.target)
        const sourceFile = source ? parsed.fileById.get(source.fileId) : undefined
        const targetFile = target ? parsed.fileById.get(target.fileId) : undefined
        if (!sourceFile || !targetFile || sourceFile.packageId === targetFile.packageId) continue
        if (packageFilter && (!packageFilter.has(sourceFile.packageId) || !packageFilter.has(targetFile.packageId))) continue
        const sourcePkg = parsed.packageById.get(sourceFile.packageId)
        const targetPkg = parsed.packageById.get(targetFile.packageId)
        if (!sourcePkg || !targetPkg) continue
        const key = `${sourcePkg.id.length}:${sourcePkg.id}\u0000${targetPkg.id}`
        const existing = buckets.get(key)
        if (existing) {
            existing.count += 1
            existing.relTypes.add(relation.relType)
        } else {
            buckets.set(key, { source: sourcePkg, target: targetPkg, count: 1, relTypes: new Set([relation.relType]) })
        }
    }
    return Array.from(buckets.values()).sort((a, b) => b.count - a.count).slice(0, 24).map((bucket, index) => ({
        id: `pkg-rel:${index}:${bucket.source.id}->${bucket.target.id}`,
        source: bucket.source.nodeId,
        target: bucket.target.nodeId,
        label: String(bucket.count),
        data: {
            kind: 'aggregated',
            relType: Array.from(bucket.relTypes).join(', '),
            sourceEntity: bucket.source.id,
            targetEntity: bucket.target.id,
        },
        style: {
            stroke: 'rgba(212,165,116,0.42)',
            strokeWidth: Math.min(1 + Math.log2(bucket.count + 1), 5),
        },
        labelStyle: { fill: '#a39787', fontSize: 11, fontWeight: 600 },
    }))
}

type DependencyBucket = {
    sourceNodeId: string
    targetNodeId: string
    sourceEntity: string
    targetEntity: string
    count: number
    relTypes: Set<string>
}

// IMPORTS dependencies at the overview: each package->package dependency attaches to
// the LAYER node that owns its source/target package. Intra-layer dependencies are
// skipped here (they surface as package-level arrows inside the layer view).
function aggregateDependencyLayerEdges(
    dependencies: ParsedDependency[],
    layerByPackage: Map<string, CardsLayer>,
    addIssue: AddCardsGraphIssue,
): CardsFlowEdge[] {
    const buckets = new Map<string, DependencyBucket>()
    let unresolved = false
    for (const dependency of dependencies) {
        const sourceLayer = layerByPackage.get(dependency.source)
        const targetLayer = layerByPackage.get(dependency.target)
        if (!sourceLayer || !targetLayer) {
            unresolved = true
            continue
        }
        if (sourceLayer.id === targetLayer.id) continue
        addToDependencyBucket(buckets, sourceLayer.nodeId, targetLayer.nodeId, sourceLayer.id, targetLayer.id, dependency)
    }
    if (unresolved) {
        addIssue({
            level: 'dropped',
            category: 'unprojected-dependency',
            message: 'Some package dependencies referenced packages absent from the view and were not drawn.',
        })
    }
    return dependencyEdgesFromBuckets(buckets, 'layer-dep')
}

// IMPORTS dependencies inside one layer: package->package dependencies where BOTH
// packages belong to the current layer draw as package-level arrows.
function aggregateDependencyPackageEdges(
    dependencies: ParsedDependency[],
    parsed: ParsedGraph,
    packageFilter: Set<string>,
): CardsFlowEdge[] {
    const buckets = new Map<string, DependencyBucket>()
    for (const dependency of dependencies) {
        if (dependency.source === dependency.target) continue
        if (!packageFilter.has(dependency.source) || !packageFilter.has(dependency.target)) continue
        const sourcePkg = parsed.packageById.get(dependency.source)
        const targetPkg = parsed.packageById.get(dependency.target)
        if (!sourcePkg || !targetPkg) continue
        addToDependencyBucket(buckets, sourcePkg.nodeId, targetPkg.nodeId, sourcePkg.id, targetPkg.id, dependency)
    }
    return dependencyEdgesFromBuckets(buckets, 'pkg-dep')
}

function addToDependencyBucket(
    buckets: Map<string, DependencyBucket>,
    sourceNodeId: string,
    targetNodeId: string,
    sourceEntity: string,
    targetEntity: string,
    dependency: ParsedDependency,
): void {
    const weight = Math.max(1, dependency.count)
    const key = `${sourceNodeId}\u0000${targetNodeId}`
    const existing = buckets.get(key)
    if (existing) {
        existing.count += weight
        existing.relTypes.add(dependency.relType)
    } else {
        buckets.set(key, { sourceNodeId, targetNodeId, sourceEntity, targetEntity, count: weight, relTypes: new Set([dependency.relType]) })
    }
}

function dependencyEdgesFromBuckets(buckets: Map<string, DependencyBucket>, idPrefix: string): CardsFlowEdge[] {
    return Array.from(buckets.values())
        .sort((a, b) => b.count - a.count
            || a.sourceEntity.localeCompare(b.sourceEntity)
            || a.targetEntity.localeCompare(b.targetEntity))
        .slice(0, 48)
        .map((bucket, index) => dependencyEdge(`${idPrefix}:${index}:${bucket.sourceEntity}->${bucket.targetEntity}`, bucket))
}

// Directional, blue dashed arrow — visually distinct from the amber call/aggregated edges.
function dependencyEdge(id: string, bucket: DependencyBucket): CardsFlowEdge {
    const relType = Array.from(bucket.relTypes).sort().join(', ') || 'imports'
    return {
        id,
        source: bucket.sourceNodeId,
        target: bucket.targetNodeId,
        label: String(bucket.count),
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: 'rgba(96,165,250,0.85)' },
        data: {
            kind: 'dependency',
            relType,
            sourceEntity: bucket.sourceEntity,
            targetEntity: bucket.targetEntity,
            count: bucket.count,
        },
        style: {
            stroke: 'rgba(96,165,250,0.6)',
            strokeWidth: Math.min(1 + Math.log2(bucket.count + 1), 5),
            strokeDasharray: '2 3',
        },
        labelStyle: { fill: '#93b4d6', fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: 'rgba(18,18,18,.88)', fillOpacity: 0.9 },
        labelBgPadding: [5, 3],
        labelBgBorderRadius: 4,
    }
}

function buildLayerPortalGraph(
    relations: CardsRelation[],
    parsed: ParsedGraph,
    currentLayer: CardsLayer,
    layerByPackage: Map<string, CardsLayer>,
): CardsGraphSlice {
    const currentPackageIds = new Set(currentLayer.packages.map((pkg) => pkg.id))
    const targetCounts = new Map<string, { layer: CardsLayer; count: number }>()
    const edgeBuckets = new Map<string, {
        source: string
        target: string
        count: number
        relTypes: Set<string>
        sourceEntity: string
        targetEntity: string
    }>()

    for (const relation of relations) {
        const source = parsed.symbolById.get(relation.source)
        const target = parsed.symbolById.get(relation.target)
        const sourceFile = source ? parsed.fileById.get(source.fileId) : undefined
        const targetFile = target ? parsed.fileById.get(target.fileId) : undefined
        if (!sourceFile || !targetFile || sourceFile.packageId === targetFile.packageId) continue

        const sourceInCurrent = currentPackageIds.has(sourceFile.packageId)
        const targetInCurrent = currentPackageIds.has(targetFile.packageId)
        if (sourceInCurrent === targetInCurrent) continue

        const localPackageId = sourceInCurrent ? sourceFile.packageId : targetFile.packageId
        const externalPackageId = sourceInCurrent ? targetFile.packageId : sourceFile.packageId
        const externalLayer = layerByPackage.get(externalPackageId)
        if (!externalLayer || externalLayer.id === currentLayer.id) continue

        const localPackage = parsed.packageById.get(localPackageId)
        if (!localPackage) continue

        const portalId = portalLayerNodeId(externalLayer.id)
        const sourceNodeId = sourceInCurrent ? localPackage.nodeId : portalId
        const targetNodeId = sourceInCurrent ? portalId : localPackage.nodeId
        const key = `${sourceNodeId}->${targetNodeId}`
        const existing = edgeBuckets.get(key)
        if (existing) {
            existing.count += 1
            existing.relTypes.add(relation.relType)
        } else {
            edgeBuckets.set(key, {
                source: sourceNodeId,
                target: targetNodeId,
                count: 1,
                relTypes: new Set([relation.relType]),
                sourceEntity: sourceInCurrent ? localPackageId : externalLayer.id,
                targetEntity: sourceInCurrent ? externalLayer.id : localPackageId,
            })
        }

        const targetCount = targetCounts.get(externalLayer.id)
        if (targetCount) targetCount.count += 1
        else targetCounts.set(externalLayer.id, { layer: externalLayer, count: 1 })
    }

    const nodes = Array.from(targetCounts.values())
        .sort((a, b) => b.count - a.count || a.layer.title.localeCompare(b.layer.title))
        .slice(0, 8)
        .map((item) => portalLayerNode(item.layer, item.count))
    const allowedPortalIds = new Set(nodes.map((node) => node.id))
    const edges = Array.from(edgeBuckets.values())
        .filter((bucket) => allowedPortalIds.has(bucket.source) || allowedPortalIds.has(bucket.target))
        .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source) || a.target.localeCompare(b.target))
        .slice(0, 24)
        .map((bucket, index) => layerPortalEdge(bucket, index))

    return { nodes, edges }
}

function layerPortalEdge(
    bucket: {
        source: string
        target: string
        count: number
        relTypes: Set<string>
        sourceEntity: string
        targetEntity: string
    },
    index: number,
): CardsFlowEdge {
    return {
        id: `layer-portal:${index}:${bucket.source}->${bucket.target}`,
        source: bucket.source,
        target: bucket.target,
        label: String(bucket.count),
        type: 'smoothstep',
        animated: false,
        data: {
            kind: 'aggregated',
            relType: Array.from(bucket.relTypes).join(', '),
            scope: 'cross-layer',
            sourceEntity: bucket.sourceEntity,
            targetEntity: bucket.targetEntity,
        },
        style: {
            stroke: 'rgba(212,165,116,0.25)',
            strokeWidth: Math.min(1 + Math.log2(bucket.count + 1), 4),
            strokeDasharray: '5 5',
        },
        labelStyle: { fill: '#a39787', fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: 'rgba(18,18,18,.88)', fillOpacity: 0.9 },
        labelBgPadding: [5, 3],
        labelBgBorderRadius: 4,
    }
}

async function layoutOverviewWithElk(
    nodes: CardsFlowNode[],
    edges: CardsFlowEdge[],
    addIssue: AddCardsGraphIssue,
    context: string,
): Promise<CardsFlowNode[]> {
    if (nodes.length === 0) return nodes
    try {
        const positioned = await elk.layout({
            id: 'ua-cards-overview',
            layoutOptions: {
                algorithm: 'layered',
                'elk.direction': 'DOWN',
                'elk.layered.spacing.nodeNodeBetweenLayers': '72',
                'elk.spacing.nodeNode': '42',
                'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
                'elk.edgeRouting': 'ORTHOGONAL',
                'elk.padding': '[top=40,left=40,right=40,bottom=40]',
            },
            children: nodes.map((node) => ({ id: node.id, ...nodeLayoutSize(node) })),
            edges: edges.map((edge) => ({ id: edge.id, sources: [edge.source], targets: [edge.target] })),
        })
        const positions = new Map<string, { x: number; y: number }>()
        for (const child of positioned.children ?? []) {
            positions.set(child.id, { x: child.x ?? 0, y: child.y ?? 0 })
        }
        return nodes.map((node) => ({ ...node, position: positions.get(node.id) ?? node.position }))
    } catch (err) {
        addIssue({
            level: 'fatal',
            category: 'layout-fallback',
            message: `ELK layout failed for ${context}; fallback layout was used. ${err instanceof Error ? err.message : String(err)}`,
        })
        console.warn('[ua-cards] overview ELK layout failed; using fallback', err)
        return fallbackLayeredLayout(nodes)
    }
}

function hierarchyEdge(id: string, source: string, target: string, relType: string): CardsFlowEdge {
    return {
        id,
        source,
        target,
        data: { kind: 'hierarchy', relType, sourceEntity: source, targetEntity: target },
        style: { stroke: 'rgba(212,165,116,0.18)', strokeWidth: 1, strokeDasharray: '4 4' },
    }
}

function nodeLayoutSize(node: CardsFlowNode): { width: number; height: number } {
    const style = node.style as { width?: unknown; height?: unknown } | undefined
    return {
        width: typeof style?.width === 'number' ? style.width : PACKAGE_W,
        height: typeof style?.height === 'number' ? style.height : PACKAGE_H,
    }
}

function portalPackageNode(pkg: CardsPackage | undefined, fallbackId: string): CardsFlowNode {
    const id = `portal:${fallbackId}`
    return {
        id,
        type: 'package-card',
        position: { x: 0, y: 0 },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 1,
        style: { width: PACKAGE_W, height: PACKAGE_H },
        data: {
            kind: 'package',
            label: shortPackageName(pkg?.title ?? fallbackId),
            subtitle: pkg?.title ?? fallbackId,
            detail: 'Connected package',
            accent: pkg?.color ?? DEFAULT_COLOR,
            metric: `${pkg?.fileCount ?? 0} files`,
            mutedMetric: 'portal',
        },
    }
}

function portalRelationEdge(relation: CardsRelation, source: string, target: string): CardsFlowEdge {
    return {
        id: `portal:${relation.id}:${source}->${target}`,
        source,
        target,
        data: {
            kind: 'aggregated',
            relType: relation.relType,
            scope: relation.scope,
            sourceEntity: relation.source,
            targetEntity: relation.target,
        },
        style: { stroke: 'rgba(212,165,116,0.22)', strokeWidth: 1, strokeDasharray: '4 4' },
    }
}

function relationEdge(relation: CardsRelation): CardsFlowEdge {
    return {
        id: relation.id,
        source: relation.sourceNodeId,
        target: relation.targetNodeId,
        data: {
            kind: relation.aggregated ? 'aggregated' : 'relation',
            relType: relation.relType,
            scope: relation.scope,
            sourceEntity: relation.source,
            targetEntity: relation.target,
        },
        style: {
            stroke: relation.aggregated ? 'rgba(212,165,116,0.28)' : 'rgba(212,165,116,0.42)',
            strokeWidth: relation.aggregated ? 1.15 : 1.5,
        },
    }
}

interface CardsForceNode extends SimulationNodeDatum {
    id: string
    community: number
    kind: CardsNodeKind
}

interface CardsForceLink extends SimulationLinkDatum<CardsForceNode> {
    source: string | CardsForceNode
    target: string | CardsForceNode
    kind: CardsEdgeKind
}

function layoutCardsWithForce(
    nodes: CardsFlowNode[],
    edges: CardsFlowEdge[],
    communityByNode: Map<string, number>,
): CardsFlowNode[] {
    if (nodes.length === 0) return nodes

    const nodeIds = new Set(nodes.map((node) => node.id))
    const simNodes: CardsForceNode[] = nodes.map((node, index) => {
        const community = communityByNode.get(node.id) ?? 0
        const center = communityCenter(community, communityByNode)
        const jitter = deterministicJitter(node.id, index)
        return {
            id: node.id,
            community,
            kind: node.data.kind,
            x: center.x + jitter.x,
            y: center.y + jitter.y,
        }
    })
    const simLinks: CardsForceLink[] = edges
        .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target) && edge.source !== edge.target)
        .map((edge) => ({
            source: edge.source,
            target: edge.target,
            kind: edge.data?.kind ?? 'relation',
        }))

    const communityCount = Math.max(1, new Set(communityByNode.values()).size)
    const graphScale = Math.max(1200, Math.min(10000, communityCount * 120))
    const isLarge = nodes.length > 900
    const simulation = forceSimulation<CardsForceNode>(simNodes)
        .force(
            'link',
            forceLink<CardsForceNode, CardsForceLink>(simLinks)
                .id((node) => node.id)
                .distance((link) => (link.kind === 'hierarchy' ? 125 : link.kind === 'aggregated' ? 260 : 190))
                .strength((link) => (link.kind === 'hierarchy' ? 0.34 : 0.12)),
        )
        .force('charge', forceManyBody().strength(isLarge ? -680 : -520).distanceMax(1600))
        .force('center', forceCenter(0, 0).strength(0.025))
        .force(
            'collide',
            forceCollide<CardsForceNode>()
                .radius((node) => collisionRadius(node.kind))
                .strength(0.86),
        )
        .force(
            'clusterX',
            forceX<CardsForceNode>((node) => Math.cos(communityAngle(node.community, communityCount)) * graphScale).strength(0.22),
        )
        .force(
            'clusterY',
            forceY<CardsForceNode>((node) => Math.sin(communityAngle(node.community, communityCount)) * graphScale).strength(0.22),
        )

    simulation.tick(isLarge ? 220 : 180)
    simulation.stop()

    const positions = new Map(simNodes.map((node) => [node.id, { x: node.x ?? 0, y: node.y ?? 0 }]))
    return nodes.map((node) => {
        const size = nodeSize(node)
        const position = positions.get(node.id) ?? { x: 0, y: 0 }
        return {
            ...node,
            position: {
                x: position.x - size.width / 2,
                y: position.y - size.height / 2,
            },
            style: { ...(node.style ?? {}), width: size.width, height: size.height },
        }
    })
}

function nodeSize(node: CardsFlowNode): { width: number; height: number } {
    if (node.data.kind === 'package') return { width: PACKAGE_W, height: PACKAGE_H }
    if (node.data.kind === 'file') return { width: FILE_W, height: FILE_H }
    if (node.data.kind === 'portal' || node.data.kind === 'container') return nodeLayoutSize(node)
    return { width: SYMBOL_W, height: SYMBOL_H }
}

function fallbackLayeredLayout(nodes: CardsFlowNode[]): CardsFlowNode[] {
    const buckets: Record<CardsNodeKind, CardsFlowNode[]> = { container: [], package: [], file: [], symbol: [], portal: [] }
    for (const node of nodes) buckets[node.data.kind].push(node)
    const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length)))
    const gapX = 96
    const gapY = 180
    let y = 0
    const output: CardsFlowNode[] = []
    for (const kind of ['container', 'package', 'portal', 'file', 'symbol'] as CardsNodeKind[]) {
        const bucket = buckets[kind]
        const maxH = kind === 'package' ? PACKAGE_H : (kind === 'portal' || kind === 'container') ? 120 : kind === 'file' ? FILE_H : SYMBOL_H
        for (let i = 0; i < bucket.length; i++) {
            const size = nodeSize(bucket[i])
            output.push({
                ...bucket[i],
                position: {
                    x: (i % columns) * (FILE_W + gapX),
                    y: y + Math.floor(i / columns) * (maxH + 40),
                },
                style: { ...(bucket[i].style ?? {}), width: size.width, height: size.height },
            })
        }
        y += Math.ceil(bucket.length / columns) * (maxH + 40) + gapY
    }
    return output
}

function communityAngle(index: number, count: number): number {
    if (count <= 1) return 0
    return (2 * Math.PI * index) / count
}

function communityCenter(index: number, communityByNode: Map<string, number>): { x: number; y: number } {
    const communityCount = Math.max(1, new Set(communityByNode.values()).size)
    const radius = Math.max(1200, Math.min(10000, communityCount * 120))
    const angle = communityAngle(index, communityCount)
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
}

function deterministicJitter(id: string, index: number): { x: number; y: number } {
    let hash = 2166136261
    for (let i = 0; i < id.length; i++) {
        hash ^= id.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
    }
    const a = ((hash >>> 0) % 6283) / 1000
    const r = 40 + ((hash >>> 8) % 220) + (index % 17) * 3
    return { x: Math.cos(a) * r, y: Math.sin(a) * r }
}

function collisionRadius(kind: CardsNodeKind): number {
    if (kind === 'package') return Math.max(PACKAGE_W, PACKAGE_H) / 2 + 40
    if (kind === 'file') return Math.max(FILE_W, FILE_H) / 2 + 34
    if (kind === 'portal') return 150
    return Math.max(SYMBOL_W, SYMBOL_H) / 2 + 28
}

export function selectedNodes(model: CardsGraphModel, selectedNodeId: string | null): Set<string> {
    if (!selectedNodeId) return new Set()
    return new Set([selectedNodeId, ...Array.from(model.neighborsByNode.get(selectedNodeId) ?? new Set<string>())])
}

export function selectedEdges(model: CardsGraphModel, selectedNodeId: string | null): Set<string> {
    if (!selectedNodeId) return new Set()
    return new Set(Array.from(model.edgeIdsByNode.get(selectedNodeId) ?? new Set<string>()))
}

export function packageCohesion(spread: number): number {
    const safe = Math.max(0, Math.min(1, spread))
    return Math.max(0, Math.min(100, Math.round((1 - safe) * 100)))
}

// Defensive parse of the bounded-projection diagnostics (already validated upstream
// by the adapter, re-parsed here so the builder stays decoupled from the UA contract).
function parseGraphDiagnostics(value: unknown): CardsGraphDiagnostics | null {
    if (!isRecord(value)) return null
    const diagnostics: CardsGraphDiagnostics = { truncated: value.truncated === true }
    if (isRecord(value.budget)) {
        const budget: NonNullable<CardsGraphDiagnostics['budget']> = {}
        if (isFiniteNumber(value.budget.maxSymbolsTotal)) budget.maxSymbolsTotal = value.budget.maxSymbolsTotal
        if (isFiniteNumber(value.budget.maxSymbolsPerPackage)) budget.maxSymbolsPerPackage = value.budget.maxSymbolsPerPackage
        if (isFiniteNumber(value.budget.minSymbolsPerPackage)) budget.minSymbolsPerPackage = value.budget.minSymbolsPerPackage
        if (typeof value.budget.policyVersion === 'string' && value.budget.policyVersion.trim()) budget.policyVersion = value.budget.policyVersion
        if (Object.keys(budget).length > 0) diagnostics.budget = budget
    }
    if (isRecord(value.totals)) {
        const totals: NonNullable<CardsGraphDiagnostics['totals']> = {}
        const roles = parseDiagnosticsCountMap(value.totals.roles)
        if (roles) totals.roles = roles
        const edges = parseDiagnosticsCountMap(value.totals.edges)
        if (edges) totals.edges = edges
        if (Object.keys(totals).length > 0) diagnostics.totals = totals
    }
    return diagnostics
}

function parseDiagnosticsCountMap(value: unknown): Record<string, CardsGraphDiagnosticsCount> | undefined {
    if (!isRecord(value)) return undefined
    const map: Record<string, CardsGraphDiagnosticsCount> = {}
    for (const [key, raw] of Object.entries(value)) {
        if (!isRecord(raw)) continue
        const count: CardsGraphDiagnosticsCount = {}
        if (isFiniteNumber(raw.available)) count.available = raw.available
        if (isFiniteNumber(raw.returned)) count.returned = raw.returned
        if (Object.keys(count).length > 0) map[key] = count
    }
    return Object.keys(map).length > 0 ? map : undefined
}

// "This is a sampled view" notice with the budget numbers, surfaced via the
// WarningBanner so the user knows the code graph is a bounded projection, not the
// full structure. Level 'dropped' because symbols were withheld from the view.
function sampledViewIssue(diagnostics: CardsGraphDiagnostics): CardsGraphIssue {
    const parts: string[] = []
    const symbolTotals = diagnostics.totals?.roles?.symbol
    if (symbolTotals && isFiniteNumber(symbolTotals.returned) && isFiniteNumber(symbolTotals.available)) {
        parts.push(`showing ${symbolTotals.returned} of ${symbolTotals.available} symbols`)
    }
    const budget = diagnostics.budget
    if (budget) {
        const budgetParts: string[] = []
        if (isFiniteNumber(budget.maxSymbolsTotal)) budgetParts.push(`maxSymbolsTotal=${budget.maxSymbolsTotal}`)
        if (isFiniteNumber(budget.maxSymbolsPerPackage)) budgetParts.push(`maxSymbolsPerPackage=${budget.maxSymbolsPerPackage}`)
        if (budgetParts.length > 0) parts.push(`budget ${budgetParts.join(', ')}`)
    }
    const detail = parts.length > 0 ? ` (${parts.join('; ')})` : ''
    return {
        level: 'dropped',
        category: 'sampled-view',
        message: `Sampled view: this code graph is a bounded projection, not the full structure${detail}. Some symbols are not shown.`,
    }
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value)
}

function addSet(map: Map<string, Set<string>>, key: string, value: string) {
    const set = map.get(key) ?? new Set<string>()
    set.add(value)
    map.set(key, set)
}

function createIssueCollector() {
    const list: CardsGraphIssue[] = []
    const seen = new Set<string>()
    return {
        add(issue: CardsGraphIssue) {
            const key = `${issue.level}|${issue.category}|${issue.message}`
            if (seen.has(key)) return
            seen.add(key)
            list.push(issue)
        },
        items() {
            return list
        },
    }
}

function featureLabel(feature: CardsStructuralFeature): string {
    const id = feature.id
    return typeof id === 'string' || typeof id === 'number' ? String(id) : '(unknown)'
}

function packageNodeId(id: string): string {
    return `pkg:${id}`
}

function layerNodeId(id: string): string {
    return `layer:${id}`
}

function portalLayerNodeId(id: string): string {
    return `portal:layer:${id}`
}

function fileNodeId(id: string): string {
    return `file:${id}`
}

function symbolNodeId(id: string): string {
    return `sym:${id}`
}

function symbolColor(kind: string): string {
    if (kind === 'Function') return '#3b82f6'
    if (kind === 'Method') return '#22c55e'
    if (kind === 'Class') return '#f59e0b'
    if (kind === 'Struct') return '#8b5cf6'
    if (kind === 'Interface') return '#06b6d4'
    if (kind === 'Enum') return '#ec4899'
    if (kind === 'NamedType' || kind === 'TypeAlias' || kind === 'Type') return '#8b5cf6'
    if (kind === 'Constant') return '#f59e0b'
    if (kind === 'Variable') return '#3b82f6'
    return '#94a3b8'
}

function shortPackageName(pkg: string): string {
    const parts = pkg.split('/').filter(Boolean)
    if (parts.length <= 2) return pkg || '(root)'
    return parts.slice(-2).join('/')
}

function strProp(props: Record<string, unknown> | undefined, key: string): string {
    const v = props?.[key]
    return typeof v === 'string' ? v : v == null ? '' : String(v)
}

function numProp(props: Record<string, unknown> | undefined, key: string, fallback: number): number {
    const v = props?.[key]
    if (typeof v === 'number' && Number.isFinite(v)) return v
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
}

function optionalNumProp(props: Record<string, unknown> | undefined, key: string): number | undefined {
    const v = props?.[key]
    if (typeof v === 'number' && Number.isFinite(v)) return v
    const n = Number(v)
    return Number.isFinite(n) ? n : undefined
}

function baseNameClient(path: string): string {
    const parts = path.split(/[\\/]/).filter(Boolean)
    return parts[parts.length - 1] || path
}

function optionalStrProp(props: Record<string, unknown> | undefined, key: string): string | undefined {
    const v = props?.[key]
    return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

function strArrayProp(props: Record<string, unknown> | undefined, key: string): string[] | undefined {
    const v = props?.[key]
    if (!Array.isArray(v)) return undefined
    const cleaned = v.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    return cleaned.length > 0 ? cleaned : undefined
}
