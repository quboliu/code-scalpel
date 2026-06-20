export const CARDS_UA_CODE_GRAPH_KINDS = ['code', 'codebase'] as const
export const CARDS_UA_GRAPH_KINDS = [...CARDS_UA_CODE_GRAPH_KINDS, 'domain', 'knowledge'] as const

export const CARDS_UA_CODE_NODE_TYPES = [
    'file',
    'function',
    'class',
    'module',
    'concept',
    'config',
    'document',
    'service',
    'table',
    'endpoint',
    'pipeline',
    'schema',
    'resource',
] as const

export const CARDS_UA_DOMAIN_NODE_TYPES = ['domain', 'flow', 'step'] as const
export const CARDS_UA_KNOWLEDGE_NODE_TYPES = ['article', 'entity', 'topic', 'claim', 'source'] as const
export const CARDS_UA_NODE_TYPES = [
    ...CARDS_UA_CODE_NODE_TYPES,
    ...CARDS_UA_DOMAIN_NODE_TYPES,
    ...CARDS_UA_KNOWLEDGE_NODE_TYPES,
] as const

export const CARDS_UA_CODE_EDGE_TYPES = [
    'imports',
    'exports',
    'contains',
    'inherits',
    'implements',
    'calls',
    'subscribes',
    'publishes',
    'middleware',
    'reads_from',
    'writes_to',
    'transforms',
    'validates',
    'depends_on',
    'tested_by',
    'configures',
    'related',
    'similar_to',
    'deploys',
    'serves',
    'provisions',
    'triggers',
    'migrates',
    'documents',
    'routes',
    'defines_schema',
] as const

export const CARDS_UA_DOMAIN_EDGE_TYPES = ['contains_flow', 'flow_step', 'cross_domain'] as const
export const CARDS_UA_KNOWLEDGE_EDGE_TYPES = [
    'cites',
    'contradicts',
    'builds_on',
    'exemplifies',
    'categorized_under',
    'authored_by',
    'related',
    'mentions',
    'links_to',
] as const
export const CARDS_UA_EDGE_TYPES = [
    ...CARDS_UA_CODE_EDGE_TYPES,
    ...CARDS_UA_DOMAIN_EDGE_TYPES,
    ...CARDS_UA_KNOWLEDGE_EDGE_TYPES,
] as const

export const CARDS_UA_GRAPH_DIRECTIONS = ['forward', 'backward', 'bidirectional'] as const
export const CARDS_UA_COMPLEXITIES = ['simple', 'moderate', 'complex'] as const
export const CARDS_UA_DOMAIN_ENTRY_TYPES = ['http', 'cli', 'event', 'cron', 'manual'] as const

export type CardsUaCodeGraphKind = (typeof CARDS_UA_CODE_GRAPH_KINDS)[number]
export type CardsUaGraphKind = (typeof CARDS_UA_GRAPH_KINDS)[number]

export type CardsUaCodeNodeType = (typeof CARDS_UA_CODE_NODE_TYPES)[number]
export type CardsUaDomainNodeType = (typeof CARDS_UA_DOMAIN_NODE_TYPES)[number]
export type CardsUaKnowledgeNodeType = (typeof CARDS_UA_KNOWLEDGE_NODE_TYPES)[number]
export type CardsUaNodeType = (typeof CARDS_UA_NODE_TYPES)[number]

export type CardsUaCodeEdgeType = (typeof CARDS_UA_CODE_EDGE_TYPES)[number]
export type CardsUaDomainEdgeType = (typeof CARDS_UA_DOMAIN_EDGE_TYPES)[number]
export type CardsUaKnowledgeEdgeType = (typeof CARDS_UA_KNOWLEDGE_EDGE_TYPES)[number]
export type CardsUaEdgeType = (typeof CARDS_UA_EDGE_TYPES)[number]

export type CardsUaGraphDirection = (typeof CARDS_UA_GRAPH_DIRECTIONS)[number]
export type CardsUaComplexity = (typeof CARDS_UA_COMPLEXITIES)[number]
export type CardsUaDomainEntryType = (typeof CARDS_UA_DOMAIN_ENTRY_TYPES)[number]

export type CardsUaDomainMeta = Record<string, unknown> & {
    entities?: string[]
    businessRules?: string[]
    crossDomainInteractions?: string[]
    entryPoint?: string
    entryType?: CardsUaDomainEntryType
}

export type CardsUaCodeRole = 'package' | 'file' | 'symbol'

export type CardsUaCodeMeta = Record<string, unknown> & {
    role?: CardsUaCodeRole
    packageId?: string
    fileId?: string
    loc?: number
    degree?: number
    originalType?: string
    qualifiedName?: string
    sourceId?: string
    communityId?: string
}

export type CardsUaKnowledgeMeta = Record<string, unknown> & {
    wikilinks?: string[]
    backlinks?: string[]
    category?: string
    content?: string
    excerpt?: string
    assetKind?: string
    path?: string
    sourceKind?: string
    locale?: string
    revisionId?: string
}

export type CardsUaProjectMeta = Record<string, unknown> & {
    name: string
    languages: string[]
    frameworks: string[]
    description: string
    analyzedAt: string
    gitCommitHash: string
}

export type CardsUaGraphNode<TType extends CardsUaNodeType = CardsUaNodeType> = Record<string, unknown> & {
    id: string
    type: TType
    name: string
    filePath?: string
    lineRange?: [number, number]
    summary: string
    tags: string[]
    complexity: CardsUaComplexity
    languageNotes?: string
    codeMeta?: CardsUaCodeMeta
    domainMeta?: CardsUaDomainMeta
    knowledgeMeta?: CardsUaKnowledgeMeta
}

export type CardsUaCodeNode = CardsUaGraphNode<CardsUaCodeNodeType>
export type CardsUaDomainNode = CardsUaGraphNode<CardsUaDomainNodeType>
export type CardsUaKnowledgeNode = CardsUaGraphNode<CardsUaKnowledgeNodeType>

export type CardsUaGraphEdge<TType extends CardsUaEdgeType = CardsUaEdgeType> = Record<string, unknown> & {
    source: string
    target: string
    type: TType
    direction: CardsUaGraphDirection
    description?: string
    weight: number
}

export type CardsUaCodeEdge = CardsUaGraphEdge<CardsUaCodeEdgeType>
export type CardsUaDomainEdge = CardsUaGraphEdge<CardsUaDomainEdgeType>
export type CardsUaKnowledgeEdge = CardsUaGraphEdge<CardsUaKnowledgeEdgeType>

export type CardsUaLayer = Record<string, unknown> & {
    id: string
    name: string
    description: string
    nodeIds: string[]
}

export type CardsUaTourStep = Record<string, unknown> & {
    order: number
    title: string
    description: string
    nodeIds: string[]
    languageLesson?: string
}

export type CardsUaGraphBase<
    TKind extends CardsUaGraphKind,
    TNode extends CardsUaGraphNode = CardsUaGraphNode,
    TEdge extends CardsUaGraphEdge = CardsUaGraphEdge,
> = Record<string, unknown> & {
    version: string
    kind: TKind
    project: CardsUaProjectMeta
    nodes: TNode[]
    edges: TEdge[]
    layers: CardsUaLayer[]
    tour: CardsUaTourStep[]
}

export type CardsUaCodeGraph = CardsUaGraphBase<CardsUaCodeGraphKind, CardsUaCodeNode, CardsUaCodeEdge>
export type CardsUaDomainGraph = CardsUaGraphBase<'domain', CardsUaDomainNode, CardsUaDomainEdge>
export type CardsUaKnowledgeGraph = CardsUaGraphBase<'knowledge', CardsUaKnowledgeNode, CardsUaKnowledgeEdge>
export type CardsUaGraph = CardsUaCodeGraph | CardsUaDomainGraph | CardsUaKnowledgeGraph
