// A2：API 契约类型的单一真源 = 后端 api/openapi.yaml（副本在 openapi/openapi.yaml）。
// 由 `npm run gen:api` 生成，CI 漂移门守同步。核心类型逐步从手写迁移为生成别名。
import type { components } from '@/lib/api-types.gen';

export type AssetVisibility = 'private' | 'public';

// Types
// A2：User / AuthResponse 已迁移为 OpenAPI 生成类型别名（spec 与手写逐字一致）。
export type User = components['schemas']['User'];
export type AuthResponse = components['schemas']['AuthResponse'];

// A2：spec 已覆盖 Project（api/openapi.yaml 的 schemas/Project），但前端此处对
// source_type 等用了更窄的联合类型且被大量调用点消费；迁移为生成别名前需先在
// spec 用 enum 收窄，避免生成的宽类型级联 tsc 报错（见 docs/api/README.md 尾部路径）。
export interface Project {
    id: string;
    owner_id: string;
    name: string;
    description: string;
    visibility: 'public' | 'private';
    source_type: 'git_url' | 'zip_upload';
    source_url?: string;
    language?: string;
    created_at: string;
    updated_at: string;
}

export interface Job {
    id: string;
    project_id: string;
    status: 'pending' | 'processing' | 'success' | 'failed' | 'timeout';
    language: string;
    progress: number;
    error_message?: string;
    started_at?: string;
    completed_at?: string;
    created_at: string;
}

export interface SourceUnchangedConflict {
    error: string;
    error_code: 'source_unchanged';
    message: string;
    current_source_id: string;
    last_successful_job?: Job;
}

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

export interface FileNode {
    name: string;
    path: string;
    type: 'file' | 'dir';
    size?: number;
    children?: FileNode[];
}

export interface FileTreeResponse {
    root: FileNode;
    total_files: number;
    total_dirs: number;
}

export interface FileContentResponse {
    name: string;
    extension: string;
    path: string;
    content: string;
    encoding: 'utf-8' | 'base64';
    size: number;
    line_count: number;
    truncated: boolean;
    is_binary: boolean;
}

export interface CodeAnnotation {
    id: string;
    project_id: string;
    file_path: string;
    start_line: number;
    end_line: number;
    selected_text_hash?: string;
    body_markdown: string;
    status: 'open' | 'resolved' | string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

export interface CodeAnnotationListResponse {
    items: CodeAnnotation[];
    total: number;
}

export interface CodeAnnotationCreateRequest {
    file_path: string;
    start_line: number;
    end_line: number;
    selected_text_hash?: string;
    body_markdown: string;
}

export interface CodeAnnotationUpdateRequest {
    file_path?: string;
    start_line?: number;
    end_line?: number;
    selected_text_hash?: string;
    body_markdown?: string;
    status?: 'open' | 'resolved' | string;
}

export interface SpaceNode {
    id?: string;
    name: string;
    path: string;
    type: 'file' | 'directory';
    file_kind?: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    locale?: string;
    children?: SpaceNode[];
}

/**
 * Phase C1（只读汇聚）：跨项目 Space 文件条目，来自 GET /space/my-files。
 * task 202606012100-phase-c-aggregation。
 */
export interface SpaceFileItem {
    id: string;
    project_id: string;
    project_name: string;
    path: string;
    name: string;
    file_kind: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    updated_at: string;
}

export interface SpaceMyFilesResult {
    items: SpaceFileItem[];
    total: number;
    page: number;
    page_size: number;
}

export interface SpaceTreeResponse {
    root: SpaceNode;
    total_files: number;
    total_dirs: number;
}

export interface SpaceItem {
    id: string;
    project_id: string;
    path: string;
    name: string;
    item_type: 'file' | 'directory';
    file_kind: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    mime_type?: string;
    extension?: string;
    storage_backend: 'inline' | 'object';
    current_revision_id?: string;
    source_kind: 'manual' | 'upload' | 'generated' | 'system';
    profile_role?: string;
    profile_group_id?: string;
    locale?: string;
    visibility: 'project' | 'private';
    size_bytes?: number;
    created_at: string;
    updated_at: string;
}

export interface SpaceRevision {
    id: string;
    item_id: string;
    version_no: number;
    size_bytes: number;
    checksum_sha256: string;
    encoding: string;
    change_summary?: string;
    created_by: string;
    created_at: string;
}

export interface SpaceContentResponse {
    item: SpaceItem;
    revision?: SpaceRevision;
    content: string;
    encoding: string;
    size: number;
    line_count: number;
    is_binary: boolean;
}

export interface SpaceProfileStatus {
    project_id: string;
    profile_group_id?: string;
    status: 'missing' | 'queued' | 'generating' | 'ready' | 'failed' | string;
    translation_status: 'missing' | 'stale' | 'fresh' | string;
    zh_item_id?: string;
    en_item_id?: string;
    zh_revision_id?: string;
    en_revision_id?: string;
    latest_session_id?: string;
    latest_source_job_id?: string;
    latest_commit_hash?: string;
    error_message?: string;
    generated_at?: string;
    updated_at?: string;
    is_stale?: boolean;
    can_retry?: boolean;
    last_phase?: string;
    last_error?: string;
}

export interface SpaceProfileCardResponse {
    status: SpaceProfileStatus;
    found: boolean;
    item?: SpaceItem;
    content?: SpaceContentResponse;
}

export interface SpaceProfileTriggerResponse {
    status: SpaceProfileStatus;
    triggered: boolean;
    sessions: Array<{
        language: string;
        profile_job_id?: string;
        session_id?: string;
        status: string;
        message?: string;
    }>;
    message: string;
}

export interface DocumentCollection {
    id: string;
    owner_id: string;
    name: string;
    slug: string;
    icon?: string;
    description?: string;
    visibility: 'private' | 'public';
    sort_order: number;
    created_at: string;
    updated_at: string;
}

export interface DocumentItem {
    id: string;
    collection_id: string;
    owner_id: string;
    visibility: AssetVisibility;
    parent_id?: string | null;
    title: string;
    icon?: string;
    content: unknown; // Plate JSON
    markdown?: string;
    framework?: string;
    attachments?: Record<string, unknown>;
    tags: string[];
    sort_order: number;
    word_count: number;
    is_archived: boolean;
    bound_template_version_id?: string | null;
    // Task 202605240500-doc-collections-pr2：置顶 doc 排在列表前
    is_pinned?: boolean;
    published_revision_id?: string | null;
    has_unpublished_changes?: boolean;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    // 溯源：若本文档由 codeset space 文件懒接入而来，记录来源 SpaceItem ID（列表去重用）。
    source_space_item_id?: string | null;
    created_by: string;
    created_at: string;
    updated_at: string;
}

export interface DocumentPreviewImage {
    index: number;
    url: string;
    alt?: string;
    title?: string;
    caption?: string;
    description?: string;
    description_source: 'caption' | 'alt' | 'nearby_text' | 'filename' | 'empty' | string;
}

export interface DocumentPreviewMetadata {
    summary: string;
    summary_source: 'llm' | 'attachment' | 'heuristic' | 'empty' | string;
    images: DocumentPreviewImage[];
}

export interface SourceDocumentItem {
    id: string;
    title: string;
    tags: string[];
    word_count: number;
    summary: string;
    updated_at: string;
}

export interface DocumentTagCount {
    name: string;
    count: number;
    // Task 202605240500-doc-collections-pr2：来自 tag_metadata LEFT JOIN
    namespace?: 'user' | 'auto';
    color?: string; // 空表示前端 fallback tagColor() hash 配色
}

export interface DocumentExtractionWorkflow {
    slug: string;            // structure | format | reasoning
    name: string;
    description: string;
    icon: string;
    output_shape: string[];
    system_prompt: string;
    bound_to: string;        // "document"
    llm_provider: string;
    llm_model: string;
}

export interface DocCreationRevision {
    id: string;
    document_id: string;
    parent_revision_id?: string;
    markdown_snapshot: string;
    content_snapshot: unknown;
    patch_json: unknown;
    session_id?: string;
    proposal_id?: string;
    document_template_version_id?: string;
    source_project_ids: string[];
    diagram_usages: unknown;
    change_kind: 'initial' | 'manual' | 'agent_suggestion' | 'agent_auto_apply' | 'restore' | string;
    apply_mode: 'confirm' | 'auto' | string;
    summary?: string;
    created_by: string;
    created_at: string;
}

export interface DocCreationDocumentResponse {
    document: DocumentItem;
    current_revision?: DocCreationRevision;
}

export interface DocCreationDraftsResponse {
    documents?: DocumentItem[]
    drafts: DocumentItem[];
    total: number;
}

export interface DocCreationProposal {
    id: string;
    document_id: string;
    base_revision_id?: string;
    session_id?: string;
    plan_id?: string;
    status: 'pending' | 'applied' | 'rejected' | 'conflicted' | string;
    operation_type: 'replace_document' | 'append_section' | 'replace_section' | string;
    patch_json: unknown;
    preview_markdown: string;
    summary?: string;
    evidence_refs: unknown;
    created_by: string;
    applied_revision_id?: string;
    created_at: string;
    updated_at: string;
}

export interface DocCreationPlan {
    id: string;
    user_id: string;
    target_document_id?: string;
    status: 'draft' | 'confirmed' | 'executed' | 'cancelled' | string;
    goal: string;
    output_language: string;
    source_project_ids: string[];
    document_template_version_id?: string;
    apply_mode: 'confirm' | 'auto' | string;
    web_policy: 'off' | 'ask' | 'auto' | string;
    operation_intent: 'create' | 'rewrite_document' | 'append_section' | 'replace_section' | string;
    plan_json: unknown;
    created_at: string;
    updated_at: string;
}

export interface DocCreationPreset {
    id: string;
    user_id: string;
    name: string;
    description?: string;
    goal: string;
    output_language: string;
    source_project_ids: string[];
    document_template_version_id?: string;
    apply_mode: 'confirm' | 'auto' | string;
    web_policy: 'off' | 'ask' | 'auto' | string;
    operation_intent: 'create' | 'rewrite_document' | 'append_section' | 'replace_section' | string;
    plan_json: unknown;
    tags: string[];
    last_used_at?: string;
    created_at: string;
    updated_at: string;
}

export interface DocCreationUsePresetResponse {
    preset: DocCreationPreset;
    plan: DocCreationPlan;
}

export interface DocCreationCollaborator {
    id: string;
    document_id: string;
    user_id: string;
    role: 'viewer' | 'commenter' | 'editor' | 'owner' | string;
    created_at: string;
    updated_at: string;
}

export interface DocumentComment {
    id: string;
    thread_id: string;
    document_id: string;
    parent_comment_id?: string;
    body: string;
    created_by: string;
    created_at: string;
    updated_at: string;
}

export interface DocumentCommentThread {
    id: string;
    document_id: string;
    revision_id?: string;
    anchor_type: string;
    anchor_json: unknown;
    status: 'open' | 'resolved' | string;
    created_by: string;
    resolved_by?: string;
    resolved_at?: string;
    created_at: string;
    updated_at: string;
    comments: DocumentComment[];
}

export interface DocCreationTemplateVersion {
    id: string;
    template_id: string;
    template_slug: string;
    template_name: string;
    version_no: number;
    body_markdown: string;
    variables_schema: unknown;
    diagram_slots: unknown;
    sample_context: unknown;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface DocCreationDocumentTemplate {
    id: string;
    slug: string;
    name: string;
    description?: string;
    category?: string;
    visibility: string;
    owner_id?: string;
    default_version_id?: string;
    published_version_id?: string | null;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface CreateTemplateFromDraftResponse {
    template: DocCreationDocumentTemplate;
    template_version: DocCreationTemplateVersion;
    sanitized: boolean;
    removed_markers: string[];
    dlp_scan_run?: DLPScanRun;
    dlp_findings?: DLPFinding[];
}

export interface DLPScanRun {
    id: string;
    document_id?: string;
    revision_id?: string;
    proposal_id?: string;
    plan_id?: string;
    scope: string;
    mode: string;
    status: string;
    input_hash: string;
    redacted_hash?: string;
    findings_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    policy_json: unknown;
    metadata_json: unknown;
    created_at: string;
}

export interface DLPFinding {
    id: string;
    scan_run_id: string;
    finding_type: string;
    detector: string;
    severity: 'high' | 'medium' | 'low' | string;
    label: string;
    start_offset: number;
    end_offset: number;
    line_number: number;
    replacement: string;
    redacted_preview: string;
    evidence_hash: string;
    metadata_json: unknown;
    created_at: string;
}

export interface DLPDraftResponse {
    scan_run: DLPScanRun;
    findings: DLPFinding[];
    redacted_markdown: string;
    revision?: DocCreationRevision;
}

export interface DocWebSearchRun {
    id: string;
    plan_id: string;
    dlp_scan_run_id?: string;
    provider: string;
    query: string;
    redacted_query: string;
    status: string;
    results_count: number;
    snapshots_count: number;
    error_message?: string;
    metadata_json: unknown;
    created_at: string;
    updated_at: string;
}

export interface DocWebSnapshot {
    id: string;
    plan_id: string;
    search_run_id?: string;
    url: string;
    final_url?: string;
    title?: string;
    snippet?: string;
    status: string;
    http_status: number;
    content_type?: string;
    content_sha256?: string;
    excerpt?: string;
    snapshot_text?: string;
    error_message?: string;
    fetched_at?: string;
    metadata_json: unknown;
    created_at: string;
    updated_at: string;
}

export interface ParadigmSectionRole {
    title: string;
    purpose: string;
    must_include: string[];
    avoid: string[];
}

export interface ParadigmStructure {
    summary: string;
    progression: string[];
    section_roles: ParadigmSectionRole[];
}

export interface ParadigmFormatRules {
    summary: string;
    tone: string[];
    heading_style: string;
    paragraph_style: string;
    lists_tables: string;
    must: string[];
    avoid: string[];
}

export interface ParadigmReasoningPattern {
    summary: string;
    claim_flow: string[];
    evidence_policy: string[];
    tradeoff_style: string;
    counterargument_handling: string;
}

export interface ParadigmOutlineSection {
    level: number;
    title: string;
    purpose: string;
    required: boolean;
}

export interface ParadigmOutline {
    enabled: boolean;
    sections: ParadigmOutlineSection[];
}

export interface ParadigmAgentApplicability {
    use_when: string[];
    avoid_when: string[];
}

export interface ParadigmAgentConstraints {
    must: string[];
    should: string[];
    avoid: string[];
}

export interface ParadigmAgentStyleProfile {
    tone: string[];
    format: string[];
    evidence: string[];
}

export interface ParadigmAgentMove {
    id: string;
    goal: string;
    inputs: string[];
    outputs: string[];
}

export interface ParadigmAgentMeta {
    meta_version?: number;
    summary: string;
    applicability: ParadigmAgentApplicability;
    priority: string[];
    constraints: ParadigmAgentConstraints;
    style_profile: ParadigmAgentStyleProfile;
    moves?: ParadigmAgentMove[];
    review_checklist?: string[];
}

export interface ParadigmDoc {
    guidance: string;
    structure_paradigm: ParadigmStructure;
    format_rules: ParadigmFormatRules;
    reasoning_pattern: ParadigmReasoningPattern;
    outline?: ParadigmOutline;
    agent_meta: ParadigmAgentMeta;
}

export interface WebSearchPlanResponse {
    run: DocWebSearchRun;
    snapshots: DocWebSnapshot[];
}

export interface ProjectDiscoveryCandidate {
    project_id: string;
    name: string;
    description?: string;
    language?: string;
    visibility: string;
    confidence: number;
    score: number;
    reason: string;
    evidence: string[];
}

export interface DiscoverProjectsResponse {
    plan: DocCreationPlan;
    candidates: ProjectDiscoveryCandidate[];
}

export interface ParadigmVersion {
    id: string;
    template_id: string;
    version_no: number;
    body_markdown: string;
    paradigm?: ParadigmDoc;
    schema_version: number;
    status: string;
    created_by?: string;
    created_at: string;
    updated_at: string;
}

export interface ParadigmTemplate {
    id: string;
    slug: string;
    name: string;
    description?: string;
    category?: string;
    visibility: string;
    owner_id?: string;
    default_version_id?: string;
    published_version_id?: string | null;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface ParadigmListItem extends ParadigmTemplate {
    default_version?: ParadigmVersion;
    versions_count: number;
    bound_documents_count: number;
}

export interface ParadigmDetail {
    template: ParadigmTemplate;
    versions: ParadigmVersion[];
}

export interface BoundParadigmSummary {
    id: string;
    name: string;
    slug: string;
}

export interface DocumentParadigmBinding {
    bound: boolean;
    bound_template_version_id?: string;
    template?: BoundParadigmSummary;
    version_no?: number;
    paradigm?: ParadigmDoc;
    schema_version?: number;
    is_outdated: boolean;
    latest_version_id?: string;
    latest_version_no?: number;
}

export interface BoundParadigmDocument {
    id: string;
    title: string;
    bound_template_version_id: string;
    version_no: number;
    is_outdated: boolean;
}

export interface DistillParadigmVersion {
    id: string;
    template_id: string;
    version_no: number;
    body_markdown: string;
    schema_version: number;
    paradigm_json?: ParadigmDoc;
    variables_schema: unknown;
    diagram_slots: unknown;
    sample_context: unknown;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface DistillParadigmResponse {
    template_id?: string;
    version_id?: string;
    version_no?: number;
    created_template: boolean;
    template: ParadigmTemplate;
    version?: DistillParadigmVersion;
    template_version?: DistillParadigmVersion;
    paradigm: ParadigmDoc;
    candidate_markdown: string;
    notice: string;
}

export interface ParadigmTurnSelectedSource {
    id: string;
    title: string;
    reason?: string;
}

export interface ParadigmTurnRequest {
    current_markdown?: string;
    message: string;
    source_document_ids?: string[];
    mode?: 'auto';
}

export interface ParadigmTurnResponse {
    assistant_text: string;
    candidate_markdown: string;
    candidate_paradigm?: ParadigmDoc;
    selected_sources?: ParadigmTurnSelectedSource[];
}

export interface DocCreationGenerateResponse {
    plan: DocCreationPlan;
    document: DocCreationDocumentResponse;
    proposal: DocCreationProposal;
}

export interface DocCreationApplyProposalResponse {
    proposal: DocCreationProposal;
    revision: DocCreationRevision;
    document: DocCreationDocumentResponse;
}

export interface DocCreationPublishResponse {
    document: DocCreationDocumentResponse;
    revision: DocCreationRevision;
    space_item: SpaceItem;
    space_revision: SpaceRevision;
}

export interface DocCreationDiagramBlock {
    index: number;
    title: string;
    engine: string;
    source: string;
    diagram_set_id?: string;
}

export interface DocCreationSaveDiagramAssetResponse {
    proposal: DocCreationProposal;
    diagram_set: DiagramSetDetail;
    diagram_set_version: DiagramSetVersion;
    diagram_block: DocCreationDiagramBlock;
}

export type StudioAssetKind = 'diagram' | 'doc';
export type StudioAssetStatus = 'draft' | 'published';
export type StudioAssetTypeFilter = 'all' | StudioAssetKind;
export type StudioAssetStatusFilter = 'all' | StudioAssetStatus;

export interface StudioAsset {
    kind: StudioAssetKind;
    id: string;
    title: string;
    engine?: string;
    status: StudioAssetStatus;
    has_unpublished_changes: boolean;
    label_ids: string[];
    updated_at: string;
    created_at: string;
}

export interface StudioListAssetsParams {
    type?: StudioAssetTypeFilter;
    status?: StudioAssetStatusFilter;
    q?: string;
    // owner-scoped label id; restricts to assets carrying that label.
    label?: string;
    page?: number;
    page_size?: number;
}

export interface StudioLabel {
    id: string;
    name: string;
    color?: string;
    count: number;
    created_at: string;
    updated_at: string;
}

export interface StudioListAssetsResponse {
    items: StudioAsset[];
    total: number;
    page: number;
    page_size: number;
}

// ── Market (community browser) types ─────────────────────────────────────────

export type MarketAssetKind = 'codeset' | 'diagram' | 'doc' | 'skill' | 'diagram_paradigm'
export type MarketAssetTypeFilter = 'all' | MarketAssetKind

export type MarketAssetSort = 'updated_at' | 'created_at' | 'name'

export interface MarketAsset {
    kind: MarketAssetKind
    id: string
    title: string
    engine?: string
    owner_id: string
    // 富预览字段（task 202606022000）：服务端在列表项内联，前端 Quick-look + 类型卡直接消费。
    description?: string
    summary?: string
    thumbnail?: string
    source?: string
    source_kind?: string
    tags?: string[]
    visibility?: string
    published_version_id?: string | null
    forked_from_id?: string | null
    forked_from_version_id?: string | null
    icon?: string
    color?: string
    category?: string
    namespace?: string
    language?: string
    updated_at: string
    created_at: string
}

export interface MarketListAssetsParams {
    type?: MarketAssetTypeFilter
    q?: string
    engine?: string
    tag?: string
    sort?: MarketAssetSort
    page?: number
    page_size?: number
}

export interface MarketListAssetsResponse {
    items: MarketAsset[]
    total: number
    page: number
    page_size: number
}

// ─────────────────────────────────────────────────────────────────────────────

export interface DocumentPublishState {
    id: string;
    visibility?: AssetVisibility;
    published_revision_id?: string | null;
    has_unpublished_changes: boolean;
}

export interface DiagramSetPublishState {
    id: string;
    latest_version_no?: number;
    visibility?: AssetVisibility;
    published_version_id?: string | null;
    has_unpublished_changes: boolean;
}

export interface DocCreationTraceSession {
    id: string;
    status: string;
    strategy?: string;
    skill_id?: string;
    output_language?: string;
    step_count: number;
    result?: string;
    error_message?: string;
    created_at: string;
    completed_at?: string;
}

export interface DocCreationTraceStep {
    step_number: number;
    step_type: string;
    tool_name?: string;
    tool_input?: string;
    tool_output?: string;
    reasoning?: string;
    duration_ms: number;
    status: string;
    prompt_tokens: number;
    completion_tokens: number;
    created_at: string;
}

export interface DocCreationTraceEvent {
    id: string;
    session_id?: string;
    proposal_id?: string;
    document_id?: string;
    plan_id?: string;
    sequence_no: number;
    event_type: string;
    namespace: string;
    name: string;
    status: string;
    tool_name?: string;
    input_json: unknown;
    output_json: unknown;
    evidence_refs: unknown;
    metadata_json: unknown;
    started_at?: string;
    completed_at?: string;
    duration_ms: number;
    created_at: string;
}

export interface DocCreationTraceEdge {
    id: string;
    session_id?: string;
    proposal_id?: string;
    source_event_id: string;
    target_event_id: string;
    edge_type: string;
    metadata_json: unknown;
    created_at: string;
}

export interface DocCreationProposalTrace {
    proposal: DocCreationProposal;
    session?: DocCreationTraceSession;
    steps: DocCreationTraceStep[];
    events: DocCreationTraceEvent[];
    edges: DocCreationTraceEdge[];
    evidence_refs: unknown;
}

// templates → diagram-sets fusion M4 (task 202605182307)
export interface DiagramSetDetail {
    id: string;
    owner_id: string;
    name: string;
    engine: string;
    source: string;
    description?: string;
    thumbnail?: string;
    author?: string;
    source_kind: 'builtin' | 'user' | 'ai_generated';
    tags: { namespace: 'auto' | 'user'; tag: string; weight: number; locked: boolean }[];
    summary?: string;
    slug?: string;
    status?: string;
    visibility: AssetVisibility;
    latest_version_no?: number;
    published_version_id?: string | null;
    has_unpublished_changes?: boolean;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    // owner & non-builtin → may save/edit. Set by GET /diagrams/:id; the public
    // read-only detail page hides write affordances when false.
    can_edit?: boolean;
    created_at: string;
    updated_at: string;
}

export interface DiagramSetVersion {
    id: string;
    diagram_set_id: string;
    version_no: number;
    title?: string;
    system_prompt: string;
    instruction_prompt: string;
    content_schema: unknown;
    template_body: string;
    content_json?: unknown;
    theme_config: unknown;
    validation_rules: unknown;
    is_default: boolean;
    created_by?: string;
    created_at: string;
}

export interface DiagramSetBinding {
    id: string;
    project_id: string;
    diagram_set_id: string;
    version_id?: string;
    created_at: string;
    diagram_set?: {
        id: string;
        name: string;
        engine: string;
        source_kind: 'builtin' | 'user' | 'ai_generated';
    };
}

export interface GenerationDiagramSetSummary {
    id: string;
    name: string;
    slug: string;
    engine: string;
    version_id: string;
    version_no: number;
    version_title?: string;
}

export interface GenerationSourceJobSummary {
    id: string;
    status: 'pending' | 'processing' | 'success' | 'failed' | 'timeout';
    language: string;
    commit_hash?: string;
    completed_at?: string;
}

export interface GenerationRun {
    id: string;
    project_id: string;
    requested_by: string;
    mode: 'document' | 'diagram';
    target_kind: string;
    status: 'pending' | 'planning' | 'running' | 'validating' | 'success' | 'failed' | 'cancelled';
    diagram_set_id: string;
    diagram_set_version_id: string;
    reference_document_ids?: string[];
    source_job_id?: string;
    source_fingerprint: string;
    model_provider?: string;
    model_name?: string;
    output_language: 'zh' | 'en';
    request_config: unknown;
    context_plan: unknown;
    error_message?: string;
    started_at?: string;
    completed_at?: string;
    created_at: string;
    updated_at: string;
    diagram_set?: GenerationDiagramSetSummary;
    source_job?: GenerationSourceJobSummary;
}

export interface WorkflowStep {
    key: string;
    label: string;
    status: 'running' | 'success' | 'failed' | 'skipped' | string;
    started_at?: string;
    completed_at?: string;
    duration_ms: number;
    error?: string;
    meta?: Record<string, unknown>;
}

export interface ArtifactRunSummary {
    id: string;
    status: GenerationRun['status'];
    mode: GenerationRun['mode'];
    target_kind: string;
    diagram_set_id: string;
    diagram_set_name: string;
    diagram_set_slug: string;
    diagram_set_version_id: string;
    diagram_set_version_no: number;
    diagram_set_title?: string;
    completed_at?: string;
}

export interface Artifact {
    id: string;
    generation_run_id: string;
    project_id: string;
    artifact_type: string;
    engine: string;
    title: string;
    summary?: string;
    status: string;
    object_key?: string;
    preview_text?: string;
    rendered_meta: unknown;
    version_no: number;
    parent_artifact_id?: string;
    created_by: string;
    created_at: string;
    updated_at: string;
    run?: ArtifactRunSummary;
}

export interface ArtifactLineageResponse {
    selected_artifact_id: string;
    root_artifact_id: string;
    artifacts: Artifact[];
    total: number;
}

export interface ArtifactContentResponse {
    artifact_id: string;
    storage: 'inline' | 's3';
    inline_content?: string;
    object_key?: string;
}

export interface ArtifactFeedback {
    id: string;
    generation_run_id: string;
    artifact_id: string;
    user_id: string;
    user_display_name?: string;
    rating?: number;
    feedback_type: 'useful' | 'inaccurate' | 'incomplete' | 'broken_format' | 'needs_revision';
    comment?: string;
    created_at: string;
}

export interface ArtifactReportDataSource {
    key: string;
    label: string;
    description?: string;
}

export interface ArtifactReportContextItem {
    source_type: string;
    source_key: string;
    title?: string;
    score?: number;
    order_no: number;
}

export interface ArtifactReportEvidenceFile {
    file_path: string;
    title?: string;
    reason?: string;
    start_line?: number;
    end_line?: number;
    score?: number;
    source_kinds?: string[];
    excerpt?: string;
    is_truncated?: boolean;
}

export interface ArtifactReportEvidenceCoverage {
    enabled: boolean;
    candidate_hits: number;
    snippet_count: number;
    files: ArtifactReportEvidenceFile[];
}

export interface ArtifactReportResponse {
    artifact_id: string;
    generation_run_id: string;
    filename: string;
    markdown: string;
    data_sources: ArtifactReportDataSource[];
    context_items: ArtifactReportContextItem[];
    evidence_coverage: ArtifactReportEvidenceCoverage;
    workflow_steps: WorkflowStep[];
    generated_at: string;
    parent_artifact_id?: string;
    version_no: number;
}

export interface LexiconEvidence {
    source: string;
    node_id?: string;
    file?: string;
    start_line?: number;
    end_line?: number;
    anchor?: string;
}

export interface LexiconTerm {
    id: string;
    project_id: string;
    analysis_version: string;
    entry_kind: 'concept' | 'symbol' | string;
    scope: 'project' | 'module' | 'file' | string;
    scope_ref: string;
    term: string;
    category: 'concept' | 'method' | 'state' | 'methodology' | 'pattern' | string;
    definition: string;
    usage: string;
    aliases: string[];
    domain?: string;
    evidence: LexiconEvidence[];
    candidate_count: number;
    updated_at: string;
}

export interface LexiconExportFile {
    space_item_id: string;
    path: string;
    mime_type?: string;
    size?: number;
}

export interface LexiconListResponse {
    terms: LexiconTerm[];
    total: number;
    page: number;
    page_size: number;
    facets: {
        scopes: string[];
        domains: string[];
    };
    exports: {
        markdown?: LexiconExportFile;
        csv?: LexiconExportFile;
        symbols_markdown?: LexiconExportFile;
        symbols_csv?: LexiconExportFile;
    };
}

export interface ArtifactTrackRun {
    id: string;
    project_id: string;
    analysis_version: string;
    track: 'enrich' | 'lexicon' | 'profile' | 'diagram' | string;
    status: 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped' | string;
    attempt: number;
    error_message?: string;
    space_item_id?: string;
    lexicon_term_count?: number;
    artifact_meta: Record<string, unknown>;
    started_at?: string;
    finished_at?: string;
    updated_at: string;
}

export interface ArtifactRunsResponse {
    project_id: string;
    analysis_version?: string;
    overall_status: 'pending' | 'running' | 'succeeded' | 'failed' | 'partial' | string;
    tracks: ArtifactTrackRun[];
}

export interface ArtifactProductStatusItem {
    key: 'knowledge_graph' | 'profile' | 'lexicon' | 'diagram' | string;
    label: string;
    status: 'missing' | 'generating' | 'success' | 'failed' | string;
    status_label: string;
    detail?: string;
    error_message?: string;
    track?: string;
    run_status?: string;
    graph_version?: string;
    layout_version?: string;
    analysis_job_id?: string;
    analysis_version?: string;
    can_rerun: boolean;
    updated_at?: string;
    run?: ArtifactTrackRun;
}

export interface ArtifactProductStatusResponse {
    project_id: string;
    items: ArtifactProductStatusItem[];
    updated_at: string;
}

export interface ObservabilitySummary {
    projects_total: number;
    jobs_total: number;
    pending_jobs: number;
    processing_jobs: number;
    success_jobs: number;
    failed_jobs: number;
    timeout_jobs: number;
    stalled_jobs: number;
    active_languages: number;
}

export interface ObservabilityGenerationSummary {
    runs_total: number;
    pending_runs: number;
    active_runs: number;
    success_runs: number;
    failed_runs: number;
    cancelled_runs: number;
    artifacts_total: number;
}

export interface ObservabilityServiceStatus {
    key: string;
    name: string;
    status: 'up' | 'down' | 'degraded' | 'unknown';
    detail?: string;
    port?: number;
}

export interface ObservabilityMetric {
    key: string;
    label: string;
    value: number;
    unit: string;
    query?: string;
    available: boolean;
}

export interface ObservabilityWorkerPool {
    language: string;
    pool_size: number;
    busy: number;
    target: number;
    queue_depth: number;
    available: boolean;
}

export interface ObservabilityJob {
    id: string;
    project_id: string;
    project_name: string;
    status: string;
    language: string;
    progress: number;
    attempts: number;
    error_message?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
}

export interface ObservabilityGenerationRun {
    id: string;
    project_id: string;
    project_name: string;
    status: string;
    mode: string;
    target_kind: string;
    template_name: string;
    model_provider?: string;
    model_name?: string;
    artifact_count: number;
    error_message?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
}

export interface ObservabilityCount {
    key: string;
    count: number;
}

export interface ObservabilityLink {
    label: string;
    port: number;
    path?: string;
    description: string;
}

// --- Agent Observability Types ---

export interface ObservabilitySummaryResponse {
    generated_at: string;
    jobs: { total: number; processing: number; stalled: number };
    generation: { total: number; active: number; artifacts: number };
    agent: { total: number; active: number; success_rate: number; total_tokens: number };
    profile_cards: { total: number; processing: number; stale: number; failed: number };
    services: { name: string; status: string }[];
}

export interface ObservedProfileCardJob {
    id: string;
    project_id: string;
    project_name: string;
    source_job_id: string;
    session_id?: string;
    locale: string;
    status: string;
    trigger_kind: string;
    last_phase: string;
    attempts: number;
    is_stale: boolean;
    can_retry: boolean;
    last_error?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
    last_heartbeat_at?: string;
    age_seconds: number;
}

export interface ObservabilityTimeseriesSeries {
    key: string;
    label: string;
    unit?: string;
    points: number[];
}

export interface ObservabilityTimeseries {
    generated_at: string;
    days: string[];
    series: ObservabilityTimeseriesSeries[];
}

export interface ProfileCardObservabilityResponse {
    generated_at: string;
    summary: {
        jobs_total: number;
        pending: number;
        processing: number;
        success: number;
        failed: number;
        stale: number;
        manual_triggers: number;
        auto_triggers: number;
    };
    active: ObservedProfileCardJob[];
    stale: ObservedProfileCardJob[];
    recent: ObservedProfileCardJob[];
}

export interface AgentObservabilityResponse {
    generated_at: string;
    summary: AgentSectionSummary;
    tool_stats: ToolCallStats[];
    workflows: WorkflowPattern[];
    tokens_by_phase: Record<string, number>;
    recent: ObservedAgentSession[];
}

export interface AgentSectionSummary {
    sessions_total: number;
    sessions_active: number;
    sessions_success: number;
    sessions_failed: number;
    success_rate: number;
    avg_duration_ms: number;
    avg_step_count: number;
    total_prompt_tokens: number;
    total_completion_tokens: number;
}

export interface ToolCallStats {
    tool_name: string;
    call_count: number;
    avg_duration_ms: number;
    error_count: number;
    error_rate: number;
}

export interface WorkflowPattern {
    sequence: string[];
    count: number;
}

export type MemoryScope = 'user' | 'project'
export type MemoryKind = 'preference' | 'insight' | 'correction' | 'conclusion' | 'note'
export type MemorySource = 'auto' | 'confirmed'

export interface AgentMemoryEntry {
    id: string;
    type?: string;
    scope?: MemoryScope;
    owner_id?: string;
    project_id?: string;
    kind?: MemoryKind;
    title: string;
    content: string;
    source?: MemorySource;
    meta?: Record<string, unknown>;
    tags?: string[];
    created_at: string;
    updated_at?: string;
    last_used?: string;
    last_used_at?: string;
    use_count: number;
}

export interface ProviderInfo {
    name: string;
    model: string;
    available: boolean;
    supports_tool_use: boolean;
    supports_streaming: boolean;
    priority: number;
    context_window_size?: number;
}

export interface ProviderTokenStats {
    total_input: number;
    total_output: number;
    call_count: number;
}

export interface TokenStatsResponse {
    total_input: number;
    total_output: number;
    by_provider: Record<string, ProviderTokenStats>;
}

export interface BindingDetail {
    provider: string;
    model: string;
}

export interface RuntimeGenerationConfig {
    provider: string;
    model: string;
    base_url: string;
    api_key_masked: string;
    configured: boolean;
    max_tokens: number;
    temperature: number;
    timeout: string;
    context_window_size: number;
}

export interface RuntimeEmbeddingConfig {
    provider: string;
    model: string;
    base_url: string;
    api_key_masked: string;
    configured: boolean;
    dimensions: number;
    send_dimensions: boolean;
}

export type RuntimeGenerationConfigPatch = Partial<{
    provider: string;
    model: string;
    base_url: string;
    api_key: string;
    max_tokens: number;
    temperature: number;
    timeout: string;
    context_window_size: number;
}>

export type RuntimeEmbeddingConfigPatch = Partial<{
    provider: string;
    model: string;
    base_url: string;
    api_key: string;
    dimensions: number;
    send_dimensions: boolean;
}>

export interface AgentConfigResponse {
    agent: {
        max_steps: number;
        step_timeout: string;
        max_timeout: string;
        token_budget: number;
        max_parallel: number;
        context_window_size: number;
        reserved_output_tokens: number;
        memory_enabled: boolean;
        enable_evaluation: boolean;
    };
    generation: RuntimeGenerationConfig;
    embedding?: RuntimeEmbeddingConfig;
    config_source?: string;
    config_updated_at?: string | null;
    feature_flags: Record<string, unknown>;
    providers?: ProviderInfo[];
    bindings?: Record<string, BindingDetail>;
    default_provider?: string;
    token_stats?: TokenStatsResponse;
}

export interface ProvidersResponse {
    providers: ProviderInfo[];
    default: string;
}

export interface ProviderBindingsResponse {
    bindings: Record<string, BindingDetail>;
    default_provider: string;
}

export interface ToolRoutesResponse {
    routes: Record<string, BindingDetail>;
    routable_tools: string[];
}

export interface AgentStrategyDetail {
    name: string;
    description: string;
    steps: Array<{ tool_name: string; description: string; args_template: string }>;
    prompt: string;
}

export interface AgentToolMeta {
    name: string;
    description: string;
    category: string;
    parameters: Array<{ name: string; type: string; required: boolean; description: string; enum?: string[] }>;
    is_read_only: boolean;
    is_concurrency_safe: boolean;
}

export interface ObservedAgentSession {
    id: string;
    project_id: string;
    project_name: string;
    task_type: string;
    strategy: string;
    status: string;
    step_count: number;
    total_duration_ms: number;
    total_tool_calls: number;
    total_tool_errors: number;
    total_prompt_tokens: number;
    total_completion_tokens: number;
    error_message?: string;
    parent_session_id?: string;
    relay_chain_id?: string;
    relay_sequence: number;
    created_at: string;
    completed_at?: string;
}

export interface ObservabilityOverview {
    generated_at: string;
    summary: ObservabilitySummary;
    generation: {
        summary: ObservabilityGenerationSummary;
        metrics: ObservabilityMetric[];
        recent: ObservabilityGenerationRun[];
    };
    services: ObservabilityServiceStatus[];
    metrics: ObservabilityMetric[];
    worker_pools: ObservabilityWorkerPool[];
    jobs: {
        by_status: ObservabilityCount[];
        by_language: ObservabilityCount[];
        recent: ObservabilityJob[];
        stalled: ObservabilityJob[];
    };
    links: ObservabilityLink[];
}

export interface ProjectListParams {
    page?: number;
    page_size?: number;
    include_public?: boolean;
}

export interface ProjectListResponse {
    projects: Project[];
    total: number;
    page?: number;
    page_size?: number;
}

// 定时例程（Routine）类型 —— task 202606100327, ADR 0017
export type RoutineKind = 'agentic' | 'handler'
export type RoutineOrigin = 'system' | 'user' | 'cody'
export type RoutineState = 'enabled' | 'paused' | 'completed'
export type RoutineScheduleKind = 'cron' | 'interval' | 'once'
export type RoutineRunStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped' | 'timeout'

export interface Routine {
    id: string
    owner_id: string
    name: string
    description?: string
    origin: RoutineOrigin
    visibility: string
    forked_from_id?: string | null
    kind: RoutineKind
    prompt?: string
    skills?: string
    handler_key?: string
    params?: string
    side_effect_level: string
    project_id?: string
    schedule_kind: RoutineScheduleKind
    schedule_expr: string
    timezone: string
    repeat_times?: number
    repeat_done: number
    state: RoutineState
    next_run_at?: string
    last_run_at?: string
    consecutive_failures: number
    created_at: string
    updated_at: string
}

export interface RoutineRun {
    id: string
    routine_id: string
    user_id: string
    trigger: 'scheduled' | 'manual'
    status: RoutineRunStatus
    session_id?: string
    job_id?: string
    started_at?: string
    completed_at?: string
    duration_ms: number
    error_message?: string
    output_summary?: string
    created_at: string
}

export interface RecentRoutineRun extends RoutineRun {
    routine_name: string
    routine_origin: RoutineOrigin
    routine_kind: RoutineKind
}

export interface RoutineHandlerSpec {
    key: string
    title: string
    description: string
    params: { name: string; type: string; required: boolean; description: string; enum?: string[] }[]
}

export interface RoutineCreateBody {
    name: string
    description?: string
    kind: RoutineKind
    prompt?: string
    skills?: string[]
    handler_key?: string
    params?: Record<string, unknown>
    enabled_toolsets?: string[]
    project_id?: string
    schedule_kind: RoutineScheduleKind
    schedule_expr: string
    timezone?: string
    repeat_times?: number
}

export interface Hook {
    id: string
    owner_id: string
    event_type: string
    filter: string
    target: 'script' | 'skill'
    target_id: string
    enabled: boolean
    last_triggered_at?: string
    created_at: string
    updated_at: string
}


export interface CodyConversation {
    id: string;
    user_id: string;
    title: string;
    last_message_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface CodyMessage {
    id: string;
    conversation_id: string;
    role: 'user' | 'assistant' | 'system' | 'tool';
    content: string;
    metadata: string;
    created_at: string;
}

export interface AgentSessionStart {
    session_id: string;
    status: string;
}

export interface AgentSession {
    id: string;
    project_id: string;
    task_type: string;
    strategy?: string;
    status: 'pending' | 'running' | 'success' | 'failed' | 'cancelled';
    step_count: number;
    result?: string;
    error_message?: string;
    skill_id?: string;
    skill_slug?: string;
    artifact_id?: string;
    output_format?: string;
    output_language?: string;
    created_at: string;
    completed_at?: string;
}

export interface Skill {
    id: string;
    slug: string;
    name: string;
    description: string;
    category: 'analysis' | 'generation' | 'exploration' | 'custom';
    namespace?: 'doc' | 'common' | 'code' | 'draw' | 'system';
    target_type: 'codeset' | 'document' | 'draw';
    execution_mode: 'strategy' | 'freeform';
    allowed_tools: string;
    steps: string;
    prompt: string;
    config: string;
    output_format: 'markdown_report' | 'artifact';
    model_provider?: string;
    model_name?: string;
    icon?: string;
    color?: string;
    visibility: string;
    owner_id?: string;
    /** 复制到项目时绑定的代码集项目 ID；内置/全局技能为空。 */
    project_id?: string;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface StrategyStep {
    tool_name: string;
    description: string;
    args_template: string;
}

export interface ToolInfo {
    name: string;
    description: string;
    args: { name: string; type: string; required: boolean; description: string }[];
    example?: string;
}

/**
 * Enhanced tool metadata — aligned with the refactored backend Tool interface.
 * Includes category, capability declarations, and typed parameters.
 */
export interface ToolMeta {
    name: string;
    description: string;
    category?: 'graph' | 'file' | 'meta' | 'generation';
    parameters: { name: string; type: string; required: boolean; description: string; enum?: string[] }[];
    isReadOnly?: boolean;
    isConcurrencySafe?: boolean;
}

/** Node in the agent execution tree (sub-agent hierarchy). */
export interface AgentNode {
    id: string;
    parentId: string | null;
    sessionId: string;
    status: 'idle' | 'running' | 'done' | 'failed';
    prompt: string;
    result?: string;
    children: AgentNode[];
}

export interface AgentStep {
    step_number: number;
    step_type: string;
    tool_name?: string;
    tool_input?: string;
    tool_output?: string;
    reasoning?: string;
    duration_ms: number;
    status: string;
}

// ---------- 图范式（Diagram Paradigm）类型 ----------
// task 202606012100-phase-c-aggregation：Slice 2 后端 API 对应类型
// TODO(diagram-paradigm S2b/S3): 绑定/消费 UI 组件留 S2b/S3 补充

export interface DiagramParadigmVersion {
    id: string;
    template_id: string;
    version_no: number;
    body_markdown: string;
    schema_version: number;
    sample_context?: string;
    status: string;
    created_by?: string;
    created_at: string;
    updated_at: string;
}

export interface DiagramParadigmTemplate {
    id: string;
    slug: string;
    name: string;
    description?: string;
    /** engine 必填（engine-bound 硬维度，ADR 0014 §一） */
    engine: string;
    visibility: 'private' | 'public';
    owner_id?: string;
    default_version_id?: string;
    published_version_id?: string | null;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    status: 'active' | 'draft' | 'archived';
    created_at: string;
    updated_at: string;
}

export interface DiagramParadigmListItem {
    id: string;
    slug: string;
    name: string;
    description?: string;
    engine: string;
    visibility: string;
    owner_id?: string;
    default_version_id?: string;
    published_version_id?: string | null;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    status: string;
    default_version?: DiagramParadigmVersion;
    versions_count: number;
    created_at: string;
    updated_at: string;
}

export interface DiagramParadigmDetail {
    template: DiagramParadigmTemplate;
    versions: DiagramParadigmVersion[];
}

export interface DiagramParadigmDistillRequest {
    /** 目标引擎（必填，所有 source_diagram_ids 须同此引擎）*/
    engine: string;
    source_diagram_ids: string[];
    target_template_id?: string;
    goal?: string;
    name?: string;
}

export interface DiagramParadigmDistillResponse {
    template: DiagramParadigmTemplate;
    version: DiagramParadigmVersion;
    candidate_markdown: string;
    created_template: boolean;
    notice: string;
}

/** DiagramSet↔图范式 绑定状态（ADR 0014 §一 §6，Slice 3）。 */
export interface DiagramParadigmBindingResponse {
    /** 是否已绑定 */
    bound: boolean;
    /** 当前绑定版本 ID（bound=false 时为空）*/
    bound_version_id?: string;
    /** 绑定的图范式头表（bound=false 时为空）*/
    template?: DiagramParadigmTemplate;
    /** 绑定的版本详情（bound=false 时为空）*/
    version?: DiagramParadigmVersion;
    /** 是否有更新的默认版本可升级 */
    can_upgrade: boolean;
    /**
     * 借用（Reference）的上游 public 图范式已撤回（unpublish）或删除，
     * 当前停留在 body 快照。true 时 template/version 取自快照、can_upgrade 恒 false。
     * task 202606021800-market-reference。
     */
    upstream_withdrawn?: boolean;
    /** 快照停留的版本号（upstream_withdrawn=true 时有值）*/
    snapshot_version_no?: number;
}
