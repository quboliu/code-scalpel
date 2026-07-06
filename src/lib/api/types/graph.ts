// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: graph

export interface GraphNode {
    id: string;
    type: string;
    name: string;
    properties?: Record<string, unknown>;
    layout_x?: number | null;
    layout_y?: number | null;
    community_id?: string;
    layout_version?: string;
}

export interface GraphEdge {
    source: string;
    target: string;
    type: string;
    properties?: Record<string, unknown>;
}

export interface GraphData {
    nodes: GraphNode[];
    edges: GraphEdge[];
    total_nodes: number;
    total_edges: number;
    graph_version?: string;
    layout_version?: string;
}

export interface LayoutCommunity {
    id: string;
    x: number;
    y: number;
    node_count: number;
    internal_weight: number;
    external_weight: number;
}

export interface LayoutCommunityEdge {
    community_a: string;
    community_b: string;
    semantic_class: string;
    edge_count: number;
}

export interface GraphLayoutCommunities {
    graph_version: string;
    layout_version: string;
    communities: LayoutCommunity[];
    community_edges: LayoutCommunityEdge[];
}

export interface GraphLayoutRebuildResponse {
    status: 'started' | 'already_running' | string;
}

// --- Graph Explorer（六件套，后端 task 202607041311-graph-explorer-api）---
// 探索器一律使用 elementId 命名空间（catalog / search / subgraph / neighbors 一致）。
export interface GraphSchemaCount {
    name: string;
    count: number;
}

export interface GraphSchemaResponse {
    labels: GraphSchemaCount[];
    relationship_types: GraphSchemaCount[];
    property_keys: string[];
}

export interface GraphTypeCount {
    type: string;
    count: number;
}

export interface GraphStatisticsResponse {
    total_nodes: number;
    total_edges: number;
    nodes_by_type: GraphTypeCount[];
    edges_by_type: GraphTypeCount[];
    density: number;
    avg_degree: number;
}

export interface GraphSearchItem {
    element_id: string;
    name: string;
    qualified_name: string;
    type: string;
    file: string;
    start_line: number;
}

export interface GraphSearchResponse {
    items: GraphSearchItem[];
    total: number;
}

export interface GraphNeighborsResponse {
    nodes: GraphNode[];
    edges: GraphEdge[];
    truncated: boolean;
}

export interface GraphSubgraphResponse {
    nodes: GraphNode[];
    edges: GraphEdge[];
}

export interface GraphPathNode {
    id: string;
    element_id: string;
    name: string;
    type: string;
    qualified_name: string;
}

export interface GraphExplorerPath {
    nodes: GraphPathNode[];
    edge_types: string[];
    depth: number;
}

export interface GraphAllPathsResponse {
    paths: GraphExplorerPath[];
    truncated: boolean;
}

export interface GraphQAResponse {
    answer: string;
    cypher: string;
    columns?: string[];
    rows?: unknown[][];
    total_rows: number;
    error?: string;
    graph?: { nodes: GraphNode[]; edges: GraphEdge[] } | null;
}

export interface CFGBlock {
    id: string;
    index: number;
    comment: string;
    is_entry: boolean;
    is_exit: boolean;
}

export interface CFGEdge {
    source: string;
    target: string;
    branch_type: 'next' | 'true' | 'false';
}

export interface CFGData {
    function_id: string;
    function_name: string;
    blocks: CFGBlock[];
    edges: CFGEdge[];
    complexity: number;
}

// --- Package Graph types ---
export type PackageGraphData = {
    packages: PackageNodeData[]
    edges: PackageEdgeData[]
}

export type PackageNodeData = {
    id: string
    name: string
    qualified_name: string
    entity_count: number
    struct_count: number
    interface_count: number
    function_count: number
    method_count: number
}

export type PackageEdgeData = {
    source: string
    target: string
    call_count: number
}

export type PackageStructureData = {
    package_name: string
    entities: PackageEntityData[]
    edges: PackageInternalEdgeData[]
}

export type PackageEntityData = {
    id: string
    name: string
    type: string
    method_count: number
    in_calls: number
    out_calls: number
}

export type PackageInternalEdgeData = {
    source: string
    target: string
    type: string
    count: number
}

// --- Analysis types ---
export interface AnalysisPackage {
    path: string;
    name: string;
    file_count: number;
    type_count: number;
    function_count: number;
}

export interface AnalysisEntity {
    id: string;
    name: string;
    kind: string;
    qualified_name?: string;
    file?: string;
    start_line?: number;
    end_line?: number;
    start_column?: number;
    end_column?: number;
    exported?: boolean;
    signature?: string;
}

export interface AnalysisEntityDetail extends AnalysisEntity {
    doc?: string;
    properties?: Record<string, string>;
    methods?: AnalysisEntity[];
    fields?: AnalysisEntity[];
    implements?: string[];
    embeds?: string[];
}

export interface AnalysisImports {
    imports: { path: string; alias?: string }[];
    imported_by: { path: string }[];
}

export interface AnalysisCallerInfo {
    id: string;
    name: string;
    kind: string;
    file?: string;
    start_line?: number;
    depth: number;
}

export interface AnalysisCallPath {
    found: boolean;
    path: AnalysisEntity[];
    depth: number;
}

export interface AnalysisHotspot {
    id: string;
    name: string;
    file?: string;
    start_line?: number;
    count: number;
}

export interface AnalysisImpactReport {
    direct_callers: AnalysisEntity[];
    transitive_callers: AnalysisCallerInfo[];
    implementors?: AnalysisEntity[];
    readers?: AnalysisEntity[];
    writers?: AnalysisEntity[];
    affected_packages: string[];
}

export interface AnalysisImplementor {
    type_id: string;
    type_name: string;
    kind: string;
    via_pointer: boolean;
    file?: string;
    start_line?: number;
}

export interface AnalysisInterfaceInfo {
    interface_id: string;
    interface_name: string;
    method_count?: number;
    file?: string;
}

export interface AnalysisFieldAccess {
    readers: AnalysisEntity[];
    writers: AnalysisEntity[];
}

export interface AnalysisWriteConflict {
    field_id: string;
    field_name: string;
    writers: string[];
}

export interface AnalysisCoupling {
    package_path: string;
    afferent_coupling: number;
    efferent_coupling: number;
    instability: number;
}

export interface AnalysisGoroutineLaunch {
    launcher_id: string;
    launcher_name: string;
    target_id: string;
    target_name: string;
    file?: string;
    start_line?: number;
}

/** M4 GraphBookmark — 一条用户在某项目对某节点的书签（按 qualified_name 唯一） */
export interface GraphBookmark {
    id: string;
    project_id: string;
    node_qname: string;
    label?: string;
    tags: string[];
    notes?: string;
    created_at: string;
    updated_at: string;
}

export interface ListGraphBookmarksResponse {
    items: GraphBookmark[];
    total: number;
}

export interface SnapshotDiffEntry {
    entity_id: string;
    name: string;
    kind: string;
    file?: string;
    change_type: 'added' | 'removed' | 'modified';
    change_summary?: string;
}

export interface SnapshotDiff {
    old_snapshot_id: string;
    new_snapshot_id: string;
    added: SnapshotDiffEntry[] | null;
    removed: SnapshotDiffEntry[] | null;
    modified: SnapshotDiffEntry[] | null;
}

export interface AnalysisSnapshot {
    id: string;
    project_id: string;
    version: number;
    label?: string;
    commit_hash?: string;
    created_at: string;
    status: string;
    node_count: number;
    edge_count: number;
    nodes_added: number;
    nodes_modified: number;
    nodes_removed: number;
    language?: string;
    analyzer_version?: string;
}

// --- Catalog types ---
export interface CatalogTypeCount {
    type: string;
    count: number;
}

export interface CatalogSummary {
    counts: CatalogTypeCount[];
    total: number;
}

export interface CatalogEntity {
    element_id: string;
    name: string;
    qualified_name: string;
    file: string;
    start_line: number;
    end_line: number;
    properties?: Record<string, unknown>;
}

export interface CatalogEntitiesResponse {
    type: string;
    items: CatalogEntity[];
    total: number;
    page: number;
    page_size: number;
}

export interface CatalogEntityDetail {
    element_id: string;
    name: string;
    qualified_name: string;
    type: string;
    file: string;
    start_line: number;
    end_line: number;
    properties?: Record<string, unknown>;
}

export interface EntityRelation {
    direction: string;
    relation_type: string;
    target_element_id: string;
    target_name: string;
    target_qualified_name: string;
    target_type: string;
    target_file: string;
}

export interface EntityRelationsResponse {
    entity: CatalogEntityDetail;
    relations: EntityRelation[];
}

export interface CypherQueryResponse {
    columns: string[];
    rows: unknown[][];
    total_rows: number;
    cypher: string;
}

export interface FileGraphNode {
    id: string;
    name: string;
    qualified_name: string;
    type: string;
    file: string;
    start_line: number;
    end_line: number;
    internal: boolean;
}

export interface FileGraphEdge {
    source: string;
    target: string;
    type: string;
}

export interface FileGraphResponse {
    nodes: FileGraphNode[];
    edges: FileGraphEdge[];
    file_path: string;
    internal_count: number;
    external_count: number;
    truncated: boolean;
}

export interface GraphMapInsightRequest {
    kind: 'package' | 'file' | 'symbol';
    key: string;
    title?: string;
    context?: unknown;
    refresh?: boolean;
}

export interface GraphMapInsightResponse {
    kind: 'package' | 'file' | 'symbol';
    key: string;
    title?: string;
    answer: string;
    source: 'llm' | 'fallback' | string;
    model?: string;
    cached: boolean;
    context_hash: string;
    generated_at?: string;
    error?: string;
}
