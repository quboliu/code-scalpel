import {
    CARDS_UA_CODE_EDGE_TYPES,
    CARDS_UA_CODE_GRAPH_KINDS,
    CARDS_UA_CODE_NODE_TYPES,
    CARDS_UA_COMPLEXITIES,
    CARDS_UA_DOMAIN_EDGE_TYPES,
    CARDS_UA_DOMAIN_ENTRY_TYPES,
    CARDS_UA_DOMAIN_NODE_TYPES,
    CARDS_UA_GRAPH_DIRECTIONS,
    CARDS_UA_GRAPH_KINDS,
    CARDS_UA_KNOWLEDGE_EDGE_TYPES,
    CARDS_UA_KNOWLEDGE_NODE_TYPES,
} from './cardsUaGraphTypes'
import type {
    CardsUaCodeEdgeType,
    CardsUaCodeGraph,
    CardsUaCodeGraphKind,
    CardsUaCodeNodeType,
    CardsUaCodeRole,
    CardsUaComplexity,
    CardsUaDependencyEdge,
    CardsUaDiagnostics,
    CardsUaDiagnosticsBudget,
    CardsUaDiagnosticsCount,
    CardsUaDiagnosticsTotals,
    CardsUaDomainEdgeType,
    CardsUaDomainGraph,
    CardsUaDomainNodeType,
    CardsUaGraph,
    CardsUaGraphDirection,
    CardsUaGraphKind,
    CardsUaKnowledgeEdgeType,
    CardsUaKnowledgeGraph,
    CardsUaKnowledgeNodeType,
} from './cardsUaGraphTypes'

export function isCardsUaGraphKind(value: unknown): value is CardsUaGraphKind {
    return isKnownString(value, CARDS_UA_GRAPH_KINDS)
}

export function isCardsUaCodeGraphKind(value: unknown): value is CardsUaCodeGraphKind {
    return isKnownString(value, CARDS_UA_CODE_GRAPH_KINDS)
}

export function isCardsUaCodeNodeType(value: unknown): value is CardsUaCodeNodeType {
    return isKnownString(value, CARDS_UA_CODE_NODE_TYPES)
}

export function isCardsUaDomainNodeType(value: unknown): value is CardsUaDomainNodeType {
    return isKnownString(value, CARDS_UA_DOMAIN_NODE_TYPES)
}

export function isCardsUaKnowledgeNodeType(value: unknown): value is CardsUaKnowledgeNodeType {
    return isKnownString(value, CARDS_UA_KNOWLEDGE_NODE_TYPES)
}

export function isCardsUaCodeEdgeType(value: unknown): value is CardsUaCodeEdgeType {
    return isKnownString(value, CARDS_UA_CODE_EDGE_TYPES)
}

export function isCardsUaDomainEdgeType(value: unknown): value is CardsUaDomainEdgeType {
    return isKnownString(value, CARDS_UA_DOMAIN_EDGE_TYPES)
}

export function isCardsUaKnowledgeEdgeType(value: unknown): value is CardsUaKnowledgeEdgeType {
    return isKnownString(value, CARDS_UA_KNOWLEDGE_EDGE_TYPES)
}

export function isCardsUaGraphDirection(value: unknown): value is CardsUaGraphDirection {
    return isKnownString(value, CARDS_UA_GRAPH_DIRECTIONS)
}

export function isCardsUaComplexity(value: unknown): value is CardsUaComplexity {
    return isKnownString(value, CARDS_UA_COMPLEXITIES)
}

export function isCardsUaCodeGraph(value: unknown): value is CardsUaCodeGraph {
    return hasCardsUaGraphShape(value, isCardsUaCodeGraphKind, isCardsUaCodeNode, isCardsUaCodeEdge)
}

export function isCardsUaDomainGraph(value: unknown): value is CardsUaDomainGraph {
    return hasCardsUaGraphShape(value, (kind) => kind === 'domain', isCardsUaDomainNode, isCardsUaDomainEdge)
}

export function isCardsUaKnowledgeGraph(value: unknown): value is CardsUaKnowledgeGraph {
    return hasCardsUaGraphShape(value, (kind) => kind === 'knowledge', isCardsUaKnowledgeNode, isCardsUaKnowledgeEdge)
}

export function isCardsUaGraph(value: unknown): value is CardsUaGraph {
    if (!isRecord(value)) return false
    if (isCardsUaCodeGraphKind(value.kind)) return isCardsUaCodeGraph(value)
    if (value.kind === 'domain') return isCardsUaDomainGraph(value)
    if (value.kind === 'knowledge') return isCardsUaKnowledgeGraph(value)
    return false
}

export function parseCardsUaGraph(value: unknown): CardsUaGraph | null {
    return isCardsUaGraph(value) ? value : null
}

export function parseCardsUaCodeGraph(value: unknown): CardsUaCodeGraph | null {
    return isCardsUaCodeGraph(value) ? value : null
}

// ---- additive native CodeGraph fields (dependencyEdges / diagnostics) -------
// Parsed separately from isCardsUaCodeGraph so that a malformed *new* field never
// rejects an otherwise-valid graph: bad dependency edges are dropped item-by-item
// and bad diagnostics simply become undefined. Legacy graphs (no new fields) yield
// [] / undefined.

export function isCardsUaDependencyEdge(value: unknown): value is CardsUaDependencyEdge {
    if (!isRecord(value)) return false
    return (
        typeof value.source === 'string'
        && value.source.trim().length > 0
        && typeof value.target === 'string'
        && value.target.trim().length > 0
        && typeof value.relType === 'string'
        && value.relType.trim().length > 0
    )
}

export function parseCardsUaDependencyEdges(value: unknown): CardsUaDependencyEdge[] {
    if (!isRecord(value)) return []
    const raw = value.dependencyEdges
    if (!Array.isArray(raw)) return []
    const edges: CardsUaDependencyEdge[] = []
    for (const item of raw) {
        if (!isCardsUaDependencyEdge(item)) continue
        edges.push({
            source: item.source,
            target: item.target,
            sourceRole: isCardsUaCodeRole(item.sourceRole) ? item.sourceRole : 'package',
            targetRole: isCardsUaCodeRole(item.targetRole) ? item.targetRole : 'package',
            relType: item.relType,
            count: isFiniteNumber(item.count) ? item.count : 0,
        })
    }
    return edges
}

export function parseCardsUaDiagnostics(value: unknown): CardsUaDiagnostics | undefined {
    if (!isRecord(value)) return undefined
    const raw = value.diagnostics
    if (!isRecord(raw)) return undefined
    const diagnostics: CardsUaDiagnostics = {}
    if (typeof raw.truncated === 'boolean') diagnostics.truncated = raw.truncated
    const budget = parseDiagnosticsBudget(raw.budget)
    if (budget) diagnostics.budget = budget
    const totals = parseDiagnosticsTotals(raw.totals)
    if (totals) diagnostics.totals = totals
    return diagnostics
}

function parseDiagnosticsBudget(value: unknown): CardsUaDiagnosticsBudget | undefined {
    if (!isRecord(value)) return undefined
    const budget: CardsUaDiagnosticsBudget = {}
    if (isFiniteNumber(value.maxSymbolsTotal)) budget.maxSymbolsTotal = value.maxSymbolsTotal
    if (isFiniteNumber(value.maxSymbolsPerPackage)) budget.maxSymbolsPerPackage = value.maxSymbolsPerPackage
    if (isFiniteNumber(value.minSymbolsPerPackage)) budget.minSymbolsPerPackage = value.minSymbolsPerPackage
    if (typeof value.policyVersion === 'string' && value.policyVersion.trim()) budget.policyVersion = value.policyVersion
    return Object.keys(budget).length > 0 ? budget : undefined
}

function parseDiagnosticsTotals(value: unknown): CardsUaDiagnosticsTotals | undefined {
    if (!isRecord(value)) return undefined
    const totals: CardsUaDiagnosticsTotals = {}
    const roles = parseDiagnosticsCountMap(value.roles)
    if (roles) totals.roles = roles
    const edges = parseDiagnosticsCountMap(value.edges)
    if (edges) totals.edges = edges
    return Object.keys(totals).length > 0 ? totals : undefined
}

function parseDiagnosticsCountMap(value: unknown): Record<string, CardsUaDiagnosticsCount> | undefined {
    if (!isRecord(value)) return undefined
    const map: Record<string, CardsUaDiagnosticsCount> = {}
    for (const [key, raw] of Object.entries(value)) {
        if (!isRecord(raw)) continue
        const count: CardsUaDiagnosticsCount = {}
        if (isFiniteNumber(raw.available)) count.available = raw.available
        if (isFiniteNumber(raw.returned)) count.returned = raw.returned
        if (Object.keys(count).length > 0) map[key] = count
    }
    return Object.keys(map).length > 0 ? map : undefined
}

function isCardsUaCodeRole(value: unknown): value is CardsUaCodeRole {
    return value === 'package' || value === 'file' || value === 'symbol'
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value)
}

export function parseCardsUaDomainGraph(value: unknown): CardsUaDomainGraph | null {
    return isCardsUaDomainGraph(value) ? value : null
}

export function parseCardsUaKnowledgeGraph(value: unknown): CardsUaKnowledgeGraph | null {
    return isCardsUaKnowledgeGraph(value) ? value : null
}

export function normalizeCardsUaGraph(value: unknown): CardsUaGraph | null {
    if (!isRecord(value)) return null
    return parseCardsUaGraph(normalizeGraphRecord(value))
}

function hasCardsUaGraphShape(
    value: unknown,
    isExpectedKind: (kind: unknown) => boolean,
    isExpectedNode: (node: unknown) => boolean,
    isExpectedEdge: (edge: unknown) => boolean,
): boolean {
    if (!isRecord(value) || !isExpectedKind(value.kind)) return false
    return (
        typeof value.version === 'string'
        && isCardsUaProjectMeta(value.project)
        && Array.isArray(value.nodes)
        && value.nodes.every(isExpectedNode)
        && Array.isArray(value.edges)
        && value.edges.every(isExpectedEdge)
        && Array.isArray(value.layers)
        && value.layers.every(isCardsUaLayer)
        && Array.isArray(value.tour)
        && value.tour.every(isCardsUaTourStep)
    )
}

function isCardsUaCodeNode(value: unknown): boolean {
    return isCardsUaGraphNode(value, isCardsUaCodeNodeType)
}

function isCardsUaDomainNode(value: unknown): boolean {
    return isCardsUaGraphNode(value, isCardsUaDomainNodeType) && isOptionalDomainMeta((value as { domainMeta?: unknown }).domainMeta)
}

function isCardsUaKnowledgeNode(value: unknown): boolean {
    return isCardsUaGraphNode(value, isCardsUaKnowledgeNodeType) && isOptionalKnowledgeMeta((value as { knowledgeMeta?: unknown }).knowledgeMeta)
}

function isCardsUaGraphNode(value: unknown, isExpectedType: (type: unknown) => boolean): boolean {
    if (!isRecord(value) || !isExpectedType(value.type)) return false
    return (
        typeof value.id === 'string'
        && typeof value.name === 'string'
        && isOptionalString(value.filePath)
        && isOptionalLineRange(value.lineRange)
        && typeof value.summary === 'string'
        && isStringArray(value.tags)
        && isCardsUaComplexity(value.complexity)
        && isOptionalString(value.languageNotes)
    )
}

function isCardsUaCodeEdge(value: unknown): boolean {
    return isCardsUaGraphEdge(value, isCardsUaCodeEdgeType)
}

function isCardsUaDomainEdge(value: unknown): boolean {
    return isCardsUaGraphEdge(value, isCardsUaDomainEdgeType)
}

function isCardsUaKnowledgeEdge(value: unknown): boolean {
    return isCardsUaGraphEdge(value, isCardsUaKnowledgeEdgeType)
}

function isCardsUaGraphEdge(value: unknown, isExpectedType: (type: unknown) => boolean): boolean {
    if (!isRecord(value) || !isExpectedType(value.type)) return false
    return (
        typeof value.source === 'string'
        && typeof value.target === 'string'
        && isCardsUaGraphDirection(value.direction)
        && isOptionalString(value.description)
        && typeof value.weight === 'number'
        && Number.isFinite(value.weight)
        && value.weight >= 0
        && value.weight <= 1
    )
}

function isCardsUaProjectMeta(value: unknown): boolean {
    if (!isRecord(value)) return false
    return (
        typeof value.name === 'string'
        && isStringArray(value.languages)
        && isStringArray(value.frameworks)
        && typeof value.description === 'string'
        && typeof value.analyzedAt === 'string'
        && typeof value.gitCommitHash === 'string'
    )
}

function isCardsUaLayer(value: unknown): boolean {
    if (!isRecord(value)) return false
    return (
        typeof value.id === 'string'
        && typeof value.name === 'string'
        && typeof value.description === 'string'
        && isStringArray(value.nodeIds)
    )
}

function isCardsUaTourStep(value: unknown): boolean {
    if (!isRecord(value)) return false
    return (
        typeof value.order === 'number'
        && Number.isFinite(value.order)
        && typeof value.title === 'string'
        && typeof value.description === 'string'
        && isStringArray(value.nodeIds)
        && isOptionalString(value.languageLesson)
    )
}

function isOptionalDomainMeta(value: unknown): boolean {
    if (value === undefined) return true
    if (!isRecord(value)) return false
    return (
        isOptionalStringArray(value.entities)
        && isOptionalStringArray(value.businessRules)
        && isOptionalStringArray(value.crossDomainInteractions)
        && isOptionalString(value.entryPoint)
        && (value.entryType === undefined || isKnownString(value.entryType, CARDS_UA_DOMAIN_ENTRY_TYPES))
    )
}

function isOptionalKnowledgeMeta(value: unknown): boolean {
    if (value === undefined) return true
    if (!isRecord(value)) return false
    return (
        isOptionalStringArray(value.wikilinks)
        && isOptionalStringArray(value.backlinks)
        && isOptionalString(value.category)
        && isOptionalString(value.content)
        && isOptionalString(value.excerpt)
        && isOptionalString(value.assetKind)
        && isOptionalString(value.path)
        && isOptionalString(value.sourceKind)
        && isOptionalString(value.locale)
        && isOptionalString(value.revisionId)
    )
}

function normalizeGraphRecord(value: Record<string, unknown>): Record<string, unknown> {
    return {
        ...value,
        kind: normalizeEnumString(value.kind),
        nodes: Array.isArray(value.nodes) ? value.nodes.map(normalizeNodeRecord) : value.nodes,
        edges: Array.isArray(value.edges) ? value.edges.map(normalizeEdgeRecord) : value.edges,
    }
}

function normalizeNodeRecord(value: unknown): unknown {
    if (!isRecord(value)) return value
    return {
        ...value,
        type: normalizeEnumString(value.type),
        complexity: normalizeEnumString(value.complexity),
        domainMeta: normalizeDomainMetaRecord(value.domainMeta),
    }
}

function normalizeEdgeRecord(value: unknown): unknown {
    if (!isRecord(value)) return value
    return {
        ...value,
        type: normalizeEnumString(value.type),
        direction: normalizeEnumString(value.direction),
    }
}

function normalizeDomainMetaRecord(value: unknown): unknown {
    if (!isRecord(value)) return value
    return {
        ...value,
        entryType: normalizeEnumString(value.entryType),
    }
}

function normalizeEnumString(value: unknown): unknown {
    return typeof value === 'string' ? value.trim().toLowerCase() : value
}

function isOptionalLineRange(value: unknown): boolean {
    return (
        value === undefined
        || (
            Array.isArray(value)
            && value.length === 2
            && typeof value[0] === 'number'
            && Number.isFinite(value[0])
            && typeof value[1] === 'number'
            && Number.isFinite(value[1])
        )
    )
}

function isOptionalString(value: unknown): boolean {
    return value === undefined || typeof value === 'string'
}

function isOptionalStringArray(value: unknown): boolean {
    return value === undefined || isStringArray(value)
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isKnownString<TValue extends string>(value: unknown, allowed: readonly TValue[]): value is TValue {
    return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}
