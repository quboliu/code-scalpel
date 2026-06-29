// type-only import：共享 Composer 的结构化 @ 引用 / / 命令负载（ADR 0015）。
// 仅类型，编译期抹除，不引入运行时依赖（types.ts 无运行时副作用，无循环）。
import type { ComposerReference, ComposerCommand } from '@/components/composer/types';

const RAW_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
export type AssetVisibility = 'private' | 'public';

function normalizeApiBase(input: string) {
    const trimmed = input.replace(/\/+$/, '');
    return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

function isLoopbackHost(hostname: string) {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

export function resolveApiBase() {
    const normalized = normalizeApiBase(RAW_API_BASE);

    if (typeof window === 'undefined') {
        return normalized;
    }

    try {
        const configured = new URL(normalized);
        const current = new URL(window.location.origin);

        if (!isLoopbackHost(configured.hostname)) {
            return normalized;
        }

        if (isLoopbackHost(current.hostname)) {
            return normalized;
        }

        configured.hostname = current.hostname;
        return configured.toString().replace(/\/+$/, '');
    } catch {
        return normalized;
    }
}

// Types
export interface User {
    id: string;
    email: string;
    display_name: string;
}

export interface AuthResponse {
    token: string;
    user: User;
}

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

export interface GraphInsightsSummary {
    packages: number;
    functions: number;
    methods: number;
    calls: number;
    references: number;
    reads: number;
    writes: number;
}

export interface GraphHotspotItem {
    id?: string;
    name: string;
    qualified_name?: string;
    file?: string;
    node_type?: string;
    entity_count: number;
    incoming_calls: number;
    outgoing_calls: number;
    references: number;
    score: number;
}

export interface GraphInsights {
    summary: GraphInsightsSummary;
    hot_libraries: GraphHotspotItem[];
    hot_packages: GraphHotspotItem[];
    hot_files: GraphHotspotItem[];
    hot_functions: GraphHotspotItem[];
    cross_package_calls: GraphCallPairItem[];
    entry_functions: GraphHotspotItem[];
    cyclic_packages: GraphCycleItem[];
}

export interface GraphCallPairItem {
    source: string;
    target: string;
    calls: number;
    score: number;
}

export interface GraphCycleItem {
    left: string;
    right: string;
    calls_left: number;
    calls_right: number;
    score: number;
}

export interface GraphDrilldownLink {
    id?: string;
    name: string;
    qualified_name?: string;
    file?: string;
    node_type?: string;
    calls: number;
}

export interface GraphInsightDrilldown {
    kind: string;
    title: string;
    subtitle?: string;
    outgoing: GraphDrilldownLink[];
    incoming: GraphDrilldownLink[];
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

export interface QASource {
    name: string;
    qualified_name: string;
    entity_type: string;
    file: string;
    start_line: number;
    end_line: number;
    score: number;
    source: string;
}

export interface PipelineStep {
    name: string;
    channel: string;
    hit_count?: number;
    confidence?: number;
    duration_ms: number;
    detail?: string;
}

export interface TokenUsage {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
}

export interface PipelineMetadata {
    steps: PipelineStep[];
    total_ms: number;
    usage?: TokenUsage;
}

export interface QAResponse {
    answer: string;
    cypher: string;
    columns?: string[];
    rows?: unknown[][];
    total_rows: number;
    error?: string;
    sources?: QASource[];
    pipeline?: PipelineMetadata;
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

export interface UploadUrlResponse {
    upload_url: string;
    object_key: string;
    expires_in: number;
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

// API Error
export class ApiError extends Error {
    constructor(public status: number, message: string, public body?: unknown) {
        super(message);
        this.name = 'ApiError';
    }
}

// Shared fetch with auth injection and error handling
async function fetchRaw(
    endpoint: string,
    options: RequestInit = {},
    extraHeaders?: HeadersInit
): Promise<Response> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

    const headers: HeadersInit = {
        ...extraHeaders,
        ...options.headers,
    };

    if (token) {
        (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${resolveApiBase()}${endpoint}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new ApiError(response.status, error.error || error.message || 'Request failed', error);
    }

    return response;
}

// Helper function for JSON API calls
async function fetchApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const response = await fetchRaw(endpoint, options, { 'Content-Type': 'application/json' });

    if (response.status === 204) {
        return {} as T;
    }

    return response.json();
}

// Helper function for binary API calls
export async function fetchApiBlob(
    endpoint: string,
    options: RequestInit = {}
): Promise<{ blob: Blob; filename?: string; contentType?: string }> {
    const response = await fetchRaw(endpoint, options);

    const disposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = disposition.match(/filename="([^"]+)"/i);
    return {
        blob: await response.blob(),
        filename: filenameMatch?.[1],
        contentType: response.headers.get('Content-Type') || undefined,
    };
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

// API Client
export const api = {
    auth: {
        register: (data: { email: string; password: string; display_name: string }) =>
            fetchApi<AuthResponse>('/auth/register', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        login: (data: { email: string; password: string }) =>
            fetchApi<AuthResponse>('/auth/login', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        me: () => fetchApi<User>('/auth/me'),
    },

    projects: {
        list: (params?: { page?: number; page_size?: number; include_public?: boolean }) => {
            const searchParams = new URLSearchParams();
            if (params?.page) searchParams.set('page', String(params.page));
            if (params?.page_size) searchParams.set('page_size', String(params.page_size));
            if (params?.include_public) searchParams.set('include_public', 'true');
            const query = searchParams.toString();
            return fetchApi<{ projects: Project[]; total: number }>(`/projects${query ? `?${query}` : ''}`);
        },

        get: (id: string) => fetchApi<Project>(`/projects/${id}`),

        create: (data: { name: string; description?: string; visibility: string; source_type: string; source_url?: string; language?: string }) =>
            fetchApi<Project>('/projects', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        update: (id: string, data: { name?: string; description?: string; visibility?: string }) =>
            fetchApi<Project>(`/projects/${id}`, {
                method: 'PUT',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            fetchApi<void>(`/projects/${id}`, {
                method: 'DELETE',
            }),
    },

    upload: {
        getUrl: (projectId: string) =>
            fetchApi<UploadUrlResponse>(`/projects/${projectId}/upload-url`, {
                method: 'POST',
            }),

        confirm: (projectId: string, objectKey: string) =>
            fetchApi<{ success: boolean }>(`/projects/${projectId}/upload-complete`, {
                method: 'POST',
                body: JSON.stringify({ object_key: objectKey }),
            }),

        // Direct upload to S3 (bypasses our API)
        uploadToS3: async (uploadUrl: string, file: File) => {
            const response = await fetch(uploadUrl, {
                method: 'PUT',
                body: file,
                headers: {
                    'Content-Type': 'application/zip',
                },
            });
            if (!response.ok) {
                throw new ApiError(response.status, 'Upload failed');
            }
        },
    },

    jobs: {
        create: (projectId: string, language: string, force = false, options?: { algorithm?: string; filter_stdlib?: boolean }) =>
            fetchApi<Job>(`/projects/${projectId}/analyze`, {
                method: 'POST',
                body: JSON.stringify({ language, force, options }),
            }),

        list: (projectId: string) =>
            fetchApi<{ jobs: Job[]; total: number }>(`/projects/${projectId}/jobs`),

        get: (jobId: string) => fetchApi<Job>(`/jobs/${jobId}`),
    },

    graph: {
        get: (projectId: string, maxNodes = 500) =>
            fetchApi<GraphData>(`/projects/${projectId}/graph?max_nodes=${maxNodes}`),
        communities: (projectId: string) =>
            fetchApi<GraphLayoutCommunities>(`/projects/${projectId}/graph/layout/communities`),
        rebuildLayout: (projectId: string) =>
            fetchApi<GraphLayoutRebuildResponse>(`/projects/${projectId}/graph/layout/rebuild`, {
                method: 'POST',
            }),
        insights: (projectId: string) =>
            fetchApi<GraphInsights>(`/projects/${projectId}/graph/insights`),
        drilldown: (projectId: string, params: { kind: string; id?: string; key?: string; target?: string }) => {
            const search = new URLSearchParams();
            search.set('kind', params.kind);
            if (params.id) search.set('id', params.id);
            if (params.key) search.set('key', params.key);
            if (params.target) search.set('target', params.target);
            return fetchApi<GraphInsightDrilldown>(`/projects/${projectId}/graph/insights/drilldown?${search.toString()}`);
        },
        catalogSummary: (projectId: string) =>
            fetchApi<CatalogSummary>(`/projects/${projectId}/graph/catalog/summary`),
        catalogEntities: (projectId: string, params: { type: string; page?: number; page_size?: number; search?: string }) => {
            const search = new URLSearchParams();
            search.set('type', params.type);
            if (params.page) search.set('page', String(params.page));
            if (params.page_size) search.set('page_size', String(params.page_size));
            if (params.search) search.set('search', params.search);
            return fetchApi<CatalogEntitiesResponse>(`/projects/${projectId}/graph/catalog?${search.toString()}`);
        },
        entityRelations: (projectId: string, elementId: string) =>
            fetchApi<EntityRelationsResponse>(`/projects/${projectId}/graph/catalog/entity/${encodeURIComponent(elementId)}/relations`),
        fileGraph: (projectId: string, filePath: string) =>
            fetchApi<FileGraphResponse>(`/projects/${projectId}/graph/file?path=${encodeURIComponent(filePath)}`),
        mapInsight: (projectId: string, data: GraphMapInsightRequest) =>
            fetchApi<GraphMapInsightResponse>(`/projects/${projectId}/graph/map/insight`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
        query: (projectId: string, cypher: string) =>
            fetchApi<CypherQueryResponse>(`/projects/${projectId}/graph/query`, {
                method: 'POST',
                body: JSON.stringify({ cypher }),
            }),
        qa: (projectId: string, question: string, history?: { role: string; content: string }[]) =>
            fetchApi<QAResponse>(`/projects/${projectId}/graph/qa`, {
                method: 'POST',
                body: JSON.stringify({ question, history }),
            }),

        qaStream: async function* (projectId: string, question: string, history?: { role: string; content: string }[]): AsyncGenerator<{ event: string; data: unknown }> {
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
            const headers: HeadersInit = {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream',
            };
            if (token) {
                (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
            }
            const response = await fetch(`${resolveApiBase()}/projects/${projectId}/graph/qa`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ question, history }),
            });
            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: 'Unknown error' }));
                throw new ApiError(response.status, error.error || 'Request failed', error);
            }
            const reader = response.body?.getReader();
            if (!reader) return;
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';
                let currentEvent = '';
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim();
                    } else if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        try {
                            yield { event: currentEvent, data: JSON.parse(data) };
                        } catch {
                            yield { event: currentEvent, data };
                        }
                        currentEvent = '';
                    }
                }
            }
        },

        explainStream: async function* (projectId: string, req: {
            nodes: { id: string; name: string; type: string; package?: string }[];
            edges: { source: string; target: string; type: string }[];
            locale?: string;
        }, signal?: AbortSignal): AsyncGenerator<{ event: string; data: unknown }> {
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
            const headers: HeadersInit = {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream',
            };
            if (token) {
                (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
            }
            // signal 透传给 fetch：调用方 abort 时真正掐断底层连接，
            // 避免 React StrictMode 双挂载留下并发悬挂请求（root cause of "unexpected EOF"）。
            const response = await fetch(`${resolveApiBase()}/projects/${projectId}/graph/explain`, {
                method: 'POST',
                headers,
                body: JSON.stringify(req),
                signal,
            });
            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: 'Unknown error' }));
                throw new ApiError(response.status, error.error || 'Request failed', error);
            }
            const reader = response.body?.getReader();
            if (!reader) return;
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';
                let currentEvent = '';
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim();
                    } else if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        try {
                            yield { event: currentEvent, data: JSON.parse(data) };
                        } catch {
                            yield { event: currentEvent, data };
                        }
                        currentEvent = '';
                    }
                }
            }
        },

        cfg: (projectId: string, functionId: string) =>
            fetchApi<CFGData>(`/projects/${projectId}/graph/cfg?function_id=${encodeURIComponent(functionId)}`),

        packageGraph: (projectId: string) =>
            fetchApi<PackageGraphData>(`/projects/${projectId}/graph/packages`),
        packageStructure: (projectId: string, packageName: string) =>
            fetchApi<PackageStructureData>(`/projects/${projectId}/graph/packages/${encodeURIComponent(packageName)}/structure`),

        // Analysis API
        analysis: {
            packages: (projectId: string, filter?: string) => {
                const params = filter ? `?filter=${encodeURIComponent(filter)}` : '';
                return fetchApi<AnalysisPackage[]>(`/projects/${projectId}/graph/analysis/packages${params}`);
            },
            packageContents: (projectId: string, pkg: string, kind?: string) => {
                const params = new URLSearchParams({ package: pkg });
                if (kind) params.set('kind', kind);
                return fetchApi<AnalysisEntity[]>(`/projects/${projectId}/graph/analysis/package-contents?${params}`);
            },
            entityDetail: (projectId: string, entityId: string) =>
                fetchApi<AnalysisEntityDetail>(`/projects/${projectId}/graph/analysis/entity?entity_id=${encodeURIComponent(entityId)}`),
            fileDeclarations: (projectId: string, file: string) =>
                fetchApi<AnalysisEntity[]>(`/projects/${projectId}/graph/analysis/file-declarations?file=${encodeURIComponent(file)}`),
            imports: (projectId: string, pkg: string, direction?: string) => {
                const params = new URLSearchParams({ package: pkg });
                if (direction) params.set('direction', direction);
                return fetchApi<AnalysisImports>(`/projects/${projectId}/graph/analysis/imports?${params}`);
            },
            transitiveDeps: (projectId: string, pkg: string, maxDepth?: number) => {
                const params = new URLSearchParams({ package: pkg });
                if (maxDepth) params.set('max_depth', String(maxDepth));
                return fetchApi<AnalysisCallerInfo[]>(`/projects/${projectId}/graph/analysis/transitive-deps?${params}`);
            },
            circularDeps: (projectId: string) =>
                fetchApi<{ cycles: string[][] }>(`/projects/${projectId}/graph/analysis/circular-deps`),
            callers: (projectId: string, functionId: string, maxDepth?: number) => {
                const params = new URLSearchParams({ function_id: functionId });
                if (maxDepth) params.set('max_depth', String(maxDepth));
                return fetchApi<AnalysisCallerInfo[]>(`/projects/${projectId}/graph/analysis/callers?${params}`);
            },
            callees: (projectId: string, functionId: string, maxDepth?: number) => {
                const params = new URLSearchParams({ function_id: functionId });
                if (maxDepth) params.set('max_depth', String(maxDepth));
                return fetchApi<AnalysisCallerInfo[]>(`/projects/${projectId}/graph/analysis/callees?${params}`);
            },
            callPath: (projectId: string, from: string, to: string, maxDepth?: number) => {
                const params = new URLSearchParams({ from, to });
                if (maxDepth) params.set('max_depth', String(maxDepth));
                return fetchApi<AnalysisCallPath>(`/projects/${projectId}/graph/analysis/call-path?${params}`);
            },
            callHotspots: (projectId: string, limit?: number) => {
                const params = limit ? `?limit=${limit}` : '';
                return fetchApi<AnalysisHotspot[]>(`/projects/${projectId}/graph/analysis/call-hotspots${params}`);
            },
            impact: (projectId: string, entityId: string, maxDepth?: number) => {
                const params = new URLSearchParams({ entity_id: entityId });
                if (maxDepth) params.set('max_depth', String(maxDepth));
                return fetchApi<AnalysisImpactReport>(`/projects/${projectId}/graph/analysis/impact?${params}`);
            },
            implementations: (projectId: string, interfaceId: string) =>
                fetchApi<AnalysisImplementor[]>(`/projects/${projectId}/graph/analysis/implementations?interface_id=${encodeURIComponent(interfaceId)}`),
            interfacesOf: (projectId: string, typeId: string) =>
                fetchApi<AnalysisInterfaceInfo[]>(`/projects/${projectId}/graph/analysis/interfaces-of?type_id=${encodeURIComponent(typeId)}`),
            fieldAccess: (projectId: string, fieldId: string) =>
                fetchApi<AnalysisFieldAccess>(`/projects/${projectId}/graph/analysis/field-access?field_id=${encodeURIComponent(fieldId)}`),
            writeConflicts: (projectId: string) =>
                fetchApi<AnalysisWriteConflict[]>(`/projects/${projectId}/graph/analysis/write-conflicts`),
            complexity: (projectId: string, minComplexity?: number, limit?: number) => {
                const params = new URLSearchParams();
                if (minComplexity) params.set('min_complexity', String(minComplexity));
                if (limit) params.set('limit', String(limit));
                const qs = params.toString();
                return fetchApi<AnalysisHotspot[]>(`/projects/${projectId}/graph/analysis/complexity${qs ? '?' + qs : ''}`);
            },
            deadCode: (projectId: string, exclude?: string) => {
                const params = exclude ? `?exclude=${encodeURIComponent(exclude)}` : '';
                return fetchApi<AnalysisEntity[]>(`/projects/${projectId}/graph/analysis/dead-code${params}`);
            },
            coupling: (projectId: string) =>
                fetchApi<AnalysisCoupling[]>(`/projects/${projectId}/graph/analysis/coupling`),
            goroutines: (projectId: string) =>
                fetchApi<AnalysisGoroutineLaunch[]>(`/projects/${projectId}/graph/analysis/goroutines`),
            snapshots: (projectId: string) =>
                fetchApi<AnalysisSnapshot[]>(`/projects/${projectId}/graph/analysis/snapshots`),
            snapshotDiff: (projectId: string, fromSnapshotId: string, toSnapshotId: string) =>
                fetchApi<SnapshotDiff>(`/projects/${projectId}/graph/analysis/snapshots/diff?from=${encodeURIComponent(fromSnapshotId)}&to=${encodeURIComponent(toSnapshotId)}`),
        },

        // M4 收藏书签（每用户 × 每项目 × 每节点 unique）
        bookmarks: {
            list: (projectId: string) =>
                fetchApi<ListGraphBookmarksResponse>(`/projects/${projectId}/graph/bookmarks`),
            create: (projectId: string, data: { node_qname: string; label?: string; tags?: string[]; notes?: string }) =>
                fetchApi<GraphBookmark>(`/projects/${projectId}/graph/bookmarks`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            update: (projectId: string, bookmarkId: string, data: { label?: string; tags?: string[]; notes?: string }) =>
                fetchApi<GraphBookmark>(`/projects/${projectId}/graph/bookmarks/${bookmarkId}`, {
                    method: 'PATCH',
                    body: JSON.stringify(data),
                }),
            remove: (projectId: string, bookmarkId: string) =>
                fetchApi<{ success: boolean }>(`/projects/${projectId}/graph/bookmarks/${bookmarkId}`, {
                    method: 'DELETE',
                }),
        },
    },

    files: {
        tree: (projectId: string) =>
            fetchApi<FileTreeResponse>(`/projects/${projectId}/files/tree`),

        content: (projectId: string, filePath: string) =>
            fetchApi<FileContentResponse>(
                `/projects/${projectId}/files/content?path=${encodeURIComponent(filePath)}`
            ),
    },

    codeAnnotations: {
        list: (projectId: string, filePath?: string) => {
            const query = filePath ? `?file_path=${encodeURIComponent(filePath)}` : '';
            return fetchApi<CodeAnnotationListResponse>(`/projects/${projectId}/code-annotations${query}`);
        },
        create: (projectId: string, data: CodeAnnotationCreateRequest) =>
            fetchApi<CodeAnnotation>(`/projects/${projectId}/code-annotations`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
        update: (projectId: string, annotationId: string, data: CodeAnnotationUpdateRequest) =>
            fetchApi<CodeAnnotation>(`/projects/${projectId}/code-annotations/${annotationId}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),
        remove: (projectId: string, annotationId: string) =>
            fetchApi<{ success: boolean }>(`/projects/${projectId}/code-annotations/${annotationId}`, {
                method: 'DELETE',
            }),
    },

    space: {
        tree: (projectId: string) =>
            fetchApi<SpaceTreeResponse>(`/projects/${projectId}/space/tree`),

        content: (projectId: string, filePath: string) =>
            fetchApi<SpaceContentResponse>(
                `/projects/${projectId}/space/content?path=${encodeURIComponent(filePath)}`
            ),

        updateContent: (projectId: string, filePath: string, data: { content: string; base_revision_id?: string; change_summary?: string }) =>
            fetchApi<SpaceContentResponse>(`/projects/${projectId}/space/content?path=${encodeURIComponent(filePath)}`, {
                method: 'PUT',
                body: JSON.stringify(data),
            }),

        createItem: (projectId: string, data: { path: string; item_type?: 'file' | 'directory'; content?: string; visibility?: 'project' | 'private'; change_summary?: string }) =>
            fetchApi<SpaceContentResponse>(`/projects/${projectId}/space/items`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
        mkdir: (projectId: string, path: string, visibility: 'project' | 'private' = 'project') =>
            fetchApi<SpaceContentResponse>(`/projects/${projectId}/space/items`, {
                method: 'POST',
                body: JSON.stringify({ path, item_type: 'directory', visibility }),
            }),

        upload: async (projectId: string, file: File, path?: string, visibility: 'project' | 'private' = 'project') => {
            const form = new FormData()
            form.set('file', file)
            if (path) form.set('path', path)
            form.set('visibility', visibility)
            const response = await fetchRaw(`/projects/${projectId}/space/upload`, {
                method: 'POST',
                body: form,
            })
            return response.json() as Promise<SpaceContentResponse>
        },

        rename: (projectId: string, fromPath: string, toPath: string, expectedRevisionId?: string) =>
            fetchApi<{ item: SpaceItem; changed_items?: number; dry_run?: boolean }>(
                `/projects/${projectId}/space/items/rename`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        from_path: fromPath,
                        to_path: toPath,
                        expected_revision_id: expectedRevisionId,
                    }),
                },
            ),

        delete: (projectId: string, path: string, expectedRevisionId?: string) => {
            const params = new URLSearchParams({ path })
            if (expectedRevisionId) {
                params.set('expected_revision_id', expectedRevisionId)
            }
            return fetchApi<{ deleted_items?: number }>(`/projects/${projectId}/space/items?${params.toString()}`, {
                method: 'DELETE',
            })
        },

        profileCard: (projectId: string, lang?: 'zh' | 'en') =>
            fetchApi<SpaceProfileCardResponse>(`/projects/${projectId}/space/profile-card${lang ? `?lang=${lang}` : ''}`),

        profileStatus: (projectId: string) =>
            fetchApi<SpaceProfileStatus>(`/projects/${projectId}/space/profile-card/status`),

        /**
         * Phase C1（只读汇聚）：列当前登录用户跨所有项目的 Space 文件。
         * GET /space/my-files?kinds=markdown&q=...&page=1&page_size=20
         * task 202606012100-phase-c-aggregation。
         * TODO(phase-c2): lazy promotion / codeset↔Document 绑定。
         */
        listMyFiles: (params: {
            kinds?: string;
            q?: string;
            page?: number;
            page_size?: number;
        }) => {
            const search = new URLSearchParams()
            if (params.kinds) search.set('kinds', params.kinds)
            if (params.q) search.set('q', params.q)
            if (params.page) search.set('page', String(params.page))
            if (params.page_size) search.set('page_size', String(params.page_size))
            const qs = search.toString()
            return fetchApi<SpaceMyFilesResult>(`/space/my-files${qs ? `?${qs}` : ''}`)
        },

        /**
         * Phase C2（按需提升）：将自己的 markdown Space 文件提升为独立 Document。
         * POST /space/my-files/:itemId/promote
         * 成功返回新建的 DocumentItem（含 source_space_item_id 溯源字段）。
         * task 202606012200-phase-c2-promote
         */
        promoteFile: (itemId: string) =>
            fetchApi<DocumentItem>(`/space/my-files/${itemId}/promote`, {
                method: 'POST',
            }),
    },

    // 定时例程（Routine）—— task 202606100327, ADR 0017
    routines: {
        list: () => fetchApi<{ routines: Routine[] }>('/routines'),
        get: (id: string) => fetchApi<Routine>(`/routines/${id}`),
        create: (body: RoutineCreateBody) =>
            fetchApi<Routine>('/routines', { method: 'POST', body: JSON.stringify(body) }),
        update: (id: string, body: Partial<RoutineCreateBody> & { state?: RoutineState }) =>
            fetchApi<Routine>(`/routines/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
        remove: (id: string) => fetchApi<{ ok: boolean }>(`/routines/${id}`, { method: 'DELETE' }),
        trigger: (id: string) => fetchApi<RoutineRun>(`/routines/${id}/trigger`, { method: 'POST' }),
        fork: (id: string) => fetchApi<Routine>(`/routines/${id}/fork`, { method: 'POST' }),
        runs: (id: string, limit = 50) =>
            fetchApi<{ runs: RoutineRun[] }>(`/routines/${id}/runs?limit=${limit}`),
        recentRuns: (limit = 50) =>
            fetchApi<{ runs: RecentRoutineRun[] }>(`/routines/runs/recent?limit=${limit}`),
        handlers: () => fetchApi<{ handlers: RoutineHandlerSpec[] }>('/routines/handlers'),
    },

    hooks: {
        list: () => fetchApi<{ hooks: Hook[] }>('/hooks'),
        update: (id: string, body: Partial<Pick<Hook, 'event_type' | 'target' | 'target_id' | 'enabled'>> & { filter?: Record<string, unknown> }) =>
            fetchApi<Hook>(`/hooks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    },

    observability: {
        get: () => fetchApi<ObservabilityOverview>('/observability/overview'),
        getSummary: () => fetchApi<ObservabilitySummaryResponse>('/observability/summary'),
        getAgent: () => fetchApi<AgentObservabilityResponse>('/observability/agent'),
        getProfileCards: (params?: { limit?: number; offset?: number; status?: string; stale?: boolean }) => {
            const search = new URLSearchParams()
            if (params?.limit) search.set('limit', String(params.limit))
            if (params?.offset) search.set('offset', String(params.offset))
            if (params?.status) search.set('status', params.status)
            if (params?.stale) search.set('stale', 'true')
            const query = search.toString()
            return fetchApi<ProfileCardObservabilityResponse>(`/observability/profile-cards${query ? `?${query}` : ''}`)
        },
    },

    studio: {
        listAssets: (params?: StudioListAssetsParams) => {
            const qs = new URLSearchParams()
            if (params?.type) qs.set('type', params.type)
            if (params?.status) qs.set('status', params.status)
            if (params?.q) qs.set('q', params.q)
            if (params?.label) qs.set('label', params.label)
            if (params?.page) qs.set('page', String(params.page))
            if (params?.page_size) qs.set('page_size', String(params.page_size))
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<StudioListAssetsResponse>(`/studio/assets${query}`)
        },

        // S7 owner-scoped labels.
        labels: {
            list: () => fetchApi<{ labels: StudioLabel[]; total: number }>(`/studio/labels`),

            create: (data: { name: string; color?: string }) =>
                fetchApi<StudioLabel>(`/studio/labels`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),

            update: (id: string, data: { name?: string; color?: string }) =>
                fetchApi<StudioLabel>(`/studio/labels/${id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(data),
                }),

            delete: (id: string) =>
                fetchApi<void>(`/studio/labels/${id}`, { method: 'DELETE' }),

            attach: (id: string, data: { asset_type: StudioAssetKind; asset_id: string }) =>
                fetchApi<{ ok: boolean }>(`/studio/labels/${id}/attach`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),

            detach: (id: string, data: { asset_type: StudioAssetKind; asset_id: string }) =>
                fetchApi<{ ok: boolean }>(`/studio/labels/${id}/detach`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
        },
    },

    market: {
        listAssets: (params?: MarketListAssetsParams) => {
            const qs = new URLSearchParams()
            if (params?.type) qs.set('type', params.type)
            if (params?.q) qs.set('q', params.q)
            if (params?.engine) qs.set('engine', params.engine)
            if (params?.tag) qs.set('tag', params.tag)
            if (params?.sort) qs.set('sort', params.sort)
            if (params?.page) qs.set('page', String(params.page))
            if (params?.page_size) qs.set('page_size', String(params.page_size))
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<MarketListAssetsResponse>(`/market/assets${query}`)
        },
    },

    diagramSets: {
        // task 202605191058: add list() so Studio + agent run pages can pull
        // diagram sets without going through the useDiagramSets hook (which is
        // tied to the draw library UI's filter shape).
        list: (params?: {
            q?: string;
            engine?: string;
            source_kind?: 'builtin' | 'user' | 'ai_generated';
            tags?: string[];
            // 'public' = Market (published + builtin); 'mine' = my-asset
            // (my own non-builtin diagrams: private drafts + published).
            scope?: 'public' | 'mine';
            page?: number;
            page_size?: number;
        }) => {
            const qs = new URLSearchParams()
            if (params?.q) qs.set('q', params.q)
            if (params?.engine) qs.set('engine', params.engine)
            if (params?.source_kind) qs.set('source_kind', params.source_kind)
            if (params?.tags && params.tags.length) qs.set('tags', params.tags.join(','))
            if (params?.scope) qs.set('scope', params.scope)
            if (params?.page) qs.set('page', String(params.page))
            if (params?.page_size) qs.set('page_size', String(params.page_size))
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ items: DiagramSetDetail[]; total: number }>(`/diagrams${query}`)
        },

        get: (id: string) =>
            fetchApi<DiagramSetDetail>(`/diagrams/${id}`),

        publish: (id: string, data: { expected_version_no: number }) =>
            fetchApi<DiagramSetPublishState>(`/diagrams/${id}/publish`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        unpublish: (id: string) =>
            fetchApi<DiagramSetPublishState>(`/diagrams/${id}/unpublish`, {
                method: 'POST',
            }),

        versions: (id: string) =>
            fetchApi<{ versions: DiagramSetVersion[]; total: number }>(`/diagrams/${id}/versions`),

        getVersion: (id: string, versionId: string) =>
            fetchApi<DiagramSetVersion>(`/diagrams/${id}/versions/${versionId}`),

        createVersion: (id: string, data: {
            title?: string;
            system_prompt?: string;
            instruction_prompt?: string;
            content_schema?: unknown;
            template_body?: string;
            content_json?: unknown;
            theme_config?: unknown;
            validation_rules?: unknown;
            is_default?: boolean;
        }) =>
            fetchApi<DiagramSetVersion>(`/diagrams/${id}/versions`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        // Market fork：对 public diagram 生成私有 fork 副本。
        // 返回新副本完整信息（DiagramSetDetail）。非 public 资产 → 404。
        // TODO(market): reference 借用留 TODO。
        fork: (id: string) =>
            fetchApi<DiagramSetDetail>(`/diagrams/${id}/fork`, {
                method: 'POST',
            }),
    },

    docCollections: {
        list: () =>
            fetchApi<{ collections: DocumentCollection[]; total: number }>(`/document-collections`),

        get: (id: string) => fetchApi<DocumentCollection>(`/document-collections/${id}`),

        create: (data: { name: string; slug?: string; icon?: string; description?: string }) =>
            fetchApi<DocumentCollection>(`/document-collections`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        update: (id: string, data: { name?: string; icon?: string; description?: string }) =>
            fetchApi<DocumentCollection>(`/document-collections/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            fetchApi<void>(`/document-collections/${id}`, { method: 'DELETE' }),

        listDocuments: (collectionId: string, params?: { tag?: string }) => {
            const qs = params?.tag ? `?tag=${encodeURIComponent(params.tag)}` : ''
            return fetchApi<{ documents: DocumentItem[]; total: number }>(
                `/document-collections/${collectionId}/documents${qs}`
            )
        },

        listTags: (collectionId: string) =>
            fetchApi<{ tags: DocumentTagCount[]; total: number }>(
                `/document-collections/${collectionId}/tags`
            ),

        createDocument: (collectionId: string, data: { title: string; content?: unknown; parent_id?: string; tags?: string[] }) =>
            fetchApi<DocumentItem>(`/document-collections/${collectionId}/documents`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        // Task 202605240500-doc-collections-pr2: tag CRUD
        updateTag: (
            collectionId: string,
            name: string,
            data: { new_name?: string; color?: string; description?: string; namespace?: 'user' | 'auto' },
        ) =>
            fetchApi<DocumentTagCount>(
                `/document-collections/${collectionId}/tags/${encodeURIComponent(name)}`,
                { method: 'PATCH', body: JSON.stringify(data) },
            ),

        deleteTag: (collectionId: string, name: string) =>
            fetchApi<void>(
                `/document-collections/${collectionId}/tags/${encodeURIComponent(name)}`,
                { method: 'DELETE' },
            ),

        mergeTags: (collectionId: string, data: { from: string; to: string }) =>
            fetchApi<void>(`/document-collections/${collectionId}/tags/merge`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
    },

    documents: {
        get: (id: string) => fetchApi<DocumentItem>(`/documents/${id}`),

        publish: (id: string, data?: { expected_revision_id?: string }) =>
            fetchApi<DocumentPublishState>(`/documents/${id}/publish`, {
                method: 'POST',
                body: JSON.stringify(data ?? {}),
            }),

        unpublish: (id: string) =>
            fetchApi<DocumentPublishState>(`/documents/${id}/unpublish`, {
                method: 'POST',
            }),

        update: (id: string, data: { title?: string; content?: unknown; markdown?: string; icon?: string; is_archived?: boolean; tags?: string[]; framework?: string; attachments?: Record<string, unknown> }) =>
            fetchApi<DocumentItem>(`/documents/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            fetchApi<void>(`/documents/${id}`, { method: 'DELETE' }),

        runExtraction: (id: string, type: 'structure' | 'format' | 'reasoning') =>
            fetchApi<DocumentItem>(`/documents/${id}/extract`, {
                method: 'POST',
                body: JSON.stringify({ type }),
            }),

        listExtractionWorkflows: () =>
            fetchApi<{ workflows: DocumentExtractionWorkflow[]; total: number }>(`/document-extraction-workflows`),

        // Task 202605240500-doc-collections-pr2: pin / unpin
        pin: (id: string, isPinned: boolean) =>
            fetchApi<DocumentItem>(`/documents/${id}/pin`, {
                method: 'POST',
                body: JSON.stringify({ is_pinned: isPinned }),
            }),

        // Task 202605240500-doc-collections-pr2 PR2c: AI auto-tag
        // 返回最终合并后的 tags 数组（含 user + 新增 auto namespace）
        runAutoTag: (id: string) =>
            fetchApi<{ tags: string[] }>(`/documents/${id}/auto-tag`, {
                method: 'POST',
            }),

        // 公共文章库（仅已发布）：Market / Article 视图可复用的 public 查询。
        listPublic: (params?: { q?: string; page?: number; page_size?: number }) => {
            const qs = new URLSearchParams()
            if (params?.q) qs.set('q', params.q)
            if (params?.page) qs.set('page', String(params.page))
            if (params?.page_size) qs.set('page_size', String(params.page_size))
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ documents: DocumentItem[]; total: number; page: number; page_size: number }>(
                `/public/documents${query}`,
            )
        },

        // Market fork：对 public document 生成私有 fork 副本，存入 default collection。
        // 返回新副本完整信息（DocumentItem）。非 public 资产 → 404。
        // TODO(market): reference 借用留 TODO。
        fork: (id: string) =>
            fetchApi<DocumentItem>(`/documents/${id}/fork`, {
                method: 'POST',
            }),

        getTemplateBinding: (id: string) =>
            fetchApi<DocumentParadigmBinding>(`/documents/${id}/template`),

        setTemplateBinding: (id: string, versionId: string | null) =>
            fetchApi<DocumentParadigmBinding>(`/documents/${id}/template`, {
                method: 'PUT',
                body: JSON.stringify({ template_version_id: versionId }),
            }),

        upgradeTemplateBinding: (id: string) =>
            fetchApi<DocumentParadigmBinding>(`/documents/${id}/template/upgrade`, {
                method: 'POST',
            }),
    },

    docCreation: {
            listDrafts: () =>
                fetchApi<DocCreationDraftsResponse>(`/doc-creation/drafts`),
            createDraft: (data: { title?: string; markdown?: string; content?: unknown; tags?: string[] }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/drafts`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            getDraft: (id: string) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/drafts/${id}`),
            updateDraft: (id: string, data: { title?: string; markdown?: string; content?: unknown; summary?: string }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/drafts/${id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(data),
                }),
        listDraftRevisions: (documentId: string) =>
            fetchApi<{ revisions: DocCreationRevision[]; total: number }>(
                `/doc-creation/drafts/${documentId}/revisions`
            ),
        listDraftProposals: (documentId: string) =>
            fetchApi<{ proposals: DocCreationProposal[]; total: number }>(
                `/doc-creation/drafts/${documentId}/proposals`
            ),
            recoverDraft: (documentId: string, data: { revision_id: string }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/drafts/${documentId}/recover`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            forkDraft: (documentId: string, data: { revision_id: string; title?: string }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/drafts/${documentId}/fork`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            // Backward-compatible alias for workbench components that still use draft naming.
            forkDraftFromRevision: (documentId: string, data: { revision_id: string; title?: string }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/drafts/${documentId}/fork`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
        listDocuments: () =>
            fetchApi<{ documents: DocumentItem[]; total: number }>(`/doc-creation/documents`),
        listSourceDocuments: () =>
            fetchApi<{ documents: SourceDocumentItem[]; total: number }>(`/doc-creation/source-documents`),
            createDocument: (data: { title?: string; markdown?: string; content?: unknown; tags?: string[] }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/documents`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            getDocument: (id: string) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/documents/${id}`),
            updateDocument: (id: string, data: { title?: string; markdown?: string; content?: unknown; summary?: string }) =>
                fetchApi<DocCreationDocumentResponse>(`/doc-creation/documents/${id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(data),
                }),
            listRevisions: (documentId: string) =>
                fetchApi<{ revisions: DocCreationRevision[]; total: number }>(
                    `/doc-creation/documents/${documentId}/revisions`
                ),
            listProposals: (documentId: string) =>
                fetchApi<{ proposals: DocCreationProposal[]; total: number }>(
                    `/doc-creation/documents/${documentId}/proposals`
                ),

        createPlan: (data: {
            goal: string;
            target_document_id?: string;
            output_language?: string;
            source_project_ids?: string[];
            document_template_version_id?: string;
            apply_mode?: 'confirm' | 'auto';
            web_policy?: 'off' | 'ask' | 'auto';
            operation_intent?: 'create' | 'rewrite_document' | 'append_section' | 'replace_section' | 'replace_range';
            plan_json?: unknown;
            // ADR 0015 切片 2：共享 Composer 的结构化 @ 引用 + / 命令（加法、向后兼容）。
            // 后端 mergeReferencesIntoPlanReq 把 references 折叠进既有字段；command.skill_slug
            // 把领域命令 skill 的 prompt 拌进 goal（arm-the-turn）。
            references?: ComposerReference[];
            command?: { skill_slug?: string; builtin?: string };
        }) =>
            fetchApi<DocCreationPlan>(`/doc-creation/plans`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        getPlan: (id: string) =>
            fetchApi<DocCreationPlan>(`/doc-creation/plans/${id}`),

        updatePlan: (id: string, data: Partial<{
            goal: string;
            target_document_id: string;
            output_language: string;
            source_project_ids: string[];
            document_template_version_id: string;
            apply_mode: 'confirm' | 'auto';
            web_policy: 'off' | 'ask' | 'auto';
            operation_intent: 'create' | 'rewrite_document' | 'append_section' | 'replace_section';
            plan_json: unknown;
        }>) =>
            fetchApi<DocCreationPlan>(`/doc-creation/plans/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        listPresets: () =>
            fetchApi<{ presets: DocCreationPreset[]; total: number }>(`/doc-creation/presets`),

        createPreset: (data: {
            from_plan_id?: string;
            name: string;
            description?: string;
            goal?: string;
            output_language?: string;
            source_project_ids?: string[];
            document_template_version_id?: string;
            apply_mode?: 'confirm' | 'auto';
            web_policy?: 'off' | 'ask' | 'auto';
            operation_intent?: 'create' | 'rewrite_document' | 'append_section' | 'replace_section' | 'replace_range';
            plan_json?: unknown;
            tags?: string[];
        }) =>
            fetchApi<DocCreationPreset>(`/doc-creation/presets`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        usePreset: (id: string, data: { target_document_id?: string }) =>
            fetchApi<DocCreationUsePresetResponse>(`/doc-creation/presets/${id}/use`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        deletePreset: (id: string) =>
            fetchApi<void>(`/doc-creation/presets/${id}`, { method: 'DELETE' }),

        confirmPlan: (id: string) =>
            fetchApi<DocCreationPlan>(`/doc-creation/plans/${id}/confirm`, { method: 'POST' }),

        generatePlan: (id: string) =>
            fetchApi<DocCreationGenerateResponse>(`/doc-creation/plans/${id}/generate`, { method: 'POST' }),

        runPlanWebSearch: (planId: string, data?: {
            query?: string;
            urls?: string[];
            max_results?: number;
            snapshot?: boolean;
        }) =>
            fetchApi<WebSearchPlanResponse>(`/doc-creation/plans/${planId}/web-search`, {
                method: 'POST',
                body: JSON.stringify(data ?? {}),
            }),

        getWebSnapshot: (snapshotId: string) =>
            fetchApi<DocWebSnapshot>(`/doc-creation/web-snapshots/${snapshotId}`),

        discoverProjects: (planId: string, data?: { limit?: number; include_public?: boolean }) =>
            fetchApi<DiscoverProjectsResponse>(`/doc-creation/plans/${planId}/discover-projects`, {
                method: 'POST',
                body: JSON.stringify(data ?? {}),
            }),

        applyProposal: (id: string) =>
            fetchApi<DocCreationApplyProposalResponse>(`/doc-creation/proposals/${id}/apply`, { method: 'POST' }),

        getProposalTrace: (id: string) =>
            fetchApi<DocCreationProposalTrace>(`/doc-creation/proposals/${id}/trace`),

        saveProposalDiagramAsset: (proposalId: string, data: {
            diagram_index: number;
            name?: string;
            description?: string;
            tags?: string[];
        }) =>
            fetchApi<DocCreationSaveDiagramAssetResponse>(`/doc-creation/proposals/${proposalId}/diagrams`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        rejectProposal: (id: string) =>
            fetchApi<DocCreationProposal>(`/doc-creation/proposals/${id}/reject`, { method: 'POST' }),

        paradigmTurn: (data: ParadigmTurnRequest) =>
            fetchApi<ParadigmTurnResponse>(`/doc-creation/paradigm-turn`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        publishDraft: (documentId: string, data: {
            project_id: string;
            path?: string;
            revision_id?: string;
            proposal_id?: string;
            visibility?: 'project' | 'private';
            overwrite?: boolean;
        }) =>
            fetchApi<DocCreationPublishResponse>(`/doc-creation/drafts/${documentId}/publish`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        scanDraftDlp: (documentId: string, data?: { revision_id?: string; mode?: string }) =>
            fetchApi<DLPDraftResponse>(`/doc-creation/drafts/${documentId}/dlp-scan`, {
                method: 'POST',
                body: JSON.stringify(data ?? {}),
            }),

        redactDraftDlp: (documentId: string, data?: { revision_id?: string; mode?: string; apply?: boolean; summary?: string }) =>
            fetchApi<DLPDraftResponse>(`/doc-creation/drafts/${documentId}/dlp-redact`, {
                method: 'POST',
                body: JSON.stringify(data ?? {}),
            }),

        listCollaborators: (documentId: string) =>
            fetchApi<{ collaborators: DocCreationCollaborator[]; total: number }>(
                `/doc-creation/drafts/${documentId}/collaborators`
            ),

        addCollaborator: (documentId: string, data: { user_id: string; role?: 'viewer' | 'commenter' | 'editor' | 'owner' }) =>
            fetchApi<DocCreationCollaborator>(`/doc-creation/drafts/${documentId}/collaborators`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        removeCollaborator: (documentId: string, userId: string) =>
            fetchApi<void>(`/doc-creation/drafts/${documentId}/collaborators/${userId}`, {
                method: 'DELETE',
            }),

        listComments: (documentId: string) =>
            fetchApi<{ threads: DocumentCommentThread[]; total: number }>(`/doc-creation/drafts/${documentId}/comments`),

        createCommentThread: (documentId: string, data: {
            revision_id?: string;
            anchor_type?: 'document' | 'line' | 'range';
            anchor_json?: unknown;
            body: string;
        }) =>
            fetchApi<DocumentCommentThread>(`/doc-creation/drafts/${documentId}/comments`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        replyCommentThread: (threadId: string, data: { body: string }) =>
            fetchApi<DocumentCommentThread>(`/doc-creation/comments/${threadId}/replies`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        resolveCommentThread: (threadId: string) =>
            fetchApi<DocumentCommentThread>(`/doc-creation/comments/${threadId}/resolve`, { method: 'POST' }),

        listTemplates: () =>
            fetchApi<{ templates: DocCreationTemplateVersion[]; total: number }>(`/doc-creation/templates`),
        createTemplateFromDraft: (documentId: string, data: {
            revision_id?: string;
            name: string;
            slug?: string;
            description?: string;
            sanitize: boolean;
            tags?: string[];
        }) =>
            fetchApi<CreateTemplateFromDraftResponse>(`/doc-creation/drafts/${documentId}/templates`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        paradigms: {
            list: () =>
                fetchApi<{ paradigms: ParadigmListItem[]; total: number }>(`/doc-creation/paradigms`),
            get: (id: string) =>
                fetchApi<ParadigmDetail>(`/doc-creation/paradigms/${id}`),
            listDocuments: (id: string) =>
                fetchApi<{ documents: BoundParadigmDocument[]; total: number }>(
                    `/doc-creation/paradigms/${id}/documents`
                ),
            create: (data: { name: string; slug?: string; description?: string; body_markdown: string; schema_version?: number; paradigm?: ParadigmDoc }) =>
                fetchApi<ParadigmDetail>(`/doc-creation/paradigms`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            createVersion: (id: string, data: { body_markdown: string; schema_version?: number; set_default?: boolean; paradigm?: ParadigmDoc }) =>
                fetchApi<ParadigmDetail>(`/doc-creation/paradigms/${id}/versions`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                }),
            setDefaultVersion: (id: string, versionId: string) =>
                fetchApi<ParadigmDetail>(`/doc-creation/paradigms/${id}/default-version`, {
                    method: 'POST',
                    body: JSON.stringify({ version_id: versionId }),
                }),
            publish: (id: string) =>
                fetchApi<ParadigmDetail>(`/doc-creation/paradigms/${id}/publish`, {
                    method: 'POST',
                }),
            unpublish: (id: string) =>
                fetchApi<ParadigmDetail>(`/doc-creation/paradigms/${id}/unpublish`, {
                    method: 'POST',
                }),
            archive: (id: string) =>
                fetchApi<void>(`/doc-creation/paradigms/${id}/archive`, { method: 'POST' }),
        },

        distill: async (data: {
            source_document_ids: string[];
            target_template_id?: string;
            goal: string;
            tuning?: string;
            name?: string;
        }) => {
            const response = await fetchApi<DistillParadigmResponse>(`/doc-creation/distill`, {
                method: 'POST',
                body: JSON.stringify(data),
            });
            if (!response.version && response.template_version) {
                return { ...response, version: response.template_version };
            }
            return response;
        },
    },

    generation: {
        // task 202605191058: template_id / template_version_id → diagram_set_id /
        // diagram_set_version_id; reference_document_ids attaches 0~5 documents
        // as supplementary prompt context (D3 model).
        create: (projectId: string, data: {
            mode: 'document' | 'diagram';
            target_kind: string;
            diagram_set_id: string;
            diagram_set_version_id: string;
            reference_document_ids?: string[];
            source_job_id?: string;
            output_language?: 'zh' | 'en';
            model_provider?: string;
            model_name?: string;
            request_config?: unknown;
        }) =>
            fetchApi<GenerationRun>(`/projects/${projectId}/generation/runs`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        list: (projectId: string) =>
            fetchApi<{ runs: GenerationRun[]; total: number }>(`/projects/${projectId}/generation/runs`),

        get: (runId: string) => fetchApi<GenerationRun>(`/generation/runs/${runId}`),

        cancel: (runId: string) =>
            fetchApi<GenerationRun>(`/generation/runs/${runId}/cancel`, {
                method: 'POST',
            }),

        retry: (runId: string) =>
            fetchApi<GenerationRun>(`/generation/runs/${runId}/retry`, {
                method: 'POST',
            }),
    },

    artifacts: {
        list: (projectId: string, params?: { page?: number; page_size?: number }) => {
            const searchParams = new URLSearchParams();
            if (params?.page) searchParams.set('page', String(params.page));
            if (params?.page_size) searchParams.set('page_size', String(params.page_size));
            const query = searchParams.toString();
            return fetchApi<{ artifacts: Artifact[]; total: number; page: number; page_size: number }>(
                `/projects/${projectId}/artifacts${query ? `?${query}` : ''}`
            );
        },

        get: (artifactId: string) => fetchApi<Artifact>(`/artifacts/${artifactId}`),

        getLineage: (artifactId: string) =>
            fetchApi<ArtifactLineageResponse>(`/artifacts/${artifactId}/lineage`),

        getContent: (artifactId: string) =>
            fetchApi<ArtifactContentResponse>(`/artifacts/${artifactId}/content`),

        download: (artifactId: string) =>
            fetchApiBlob(`/artifacts/${artifactId}/download`),

        getReport: (artifactId: string) =>
            fetchApi<ArtifactReportResponse>(`/artifacts/${artifactId}/report`),

        downloadReport: (artifactId: string) =>
            fetchApiBlob(`/artifacts/${artifactId}/report/download`),

        listFeedback: (artifactId: string) =>
            fetchApi<{ feedback: ArtifactFeedback[]; total: number }>(`/artifacts/${artifactId}/feedback`),

        createFeedback: (artifactId: string, data: {
            feedback_type: ArtifactFeedback['feedback_type'];
            rating?: number;
            comment?: string;
        }) =>
            fetchApi<ArtifactFeedback>(`/artifacts/${artifactId}/feedback`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        createRevision: (artifactId: string, data?: { comment?: string }) =>
            fetchApi<GenerationRun>(`/artifacts/${artifactId}/revisions`, {
                method: 'POST',
                body: JSON.stringify(data || {}),
            }),

        runs: (projectId: string, analysisVersion?: string) => {
            const searchParams = new URLSearchParams({ view: 'runs' });
            if (analysisVersion) searchParams.set('analysis_version', analysisVersion);
            return fetchApi<ArtifactRunsResponse>(`/projects/${projectId}/artifacts?${searchParams.toString()}`);
        },
        status: (projectId: string) =>
            fetchApi<ArtifactProductStatusResponse>(`/projects/${projectId}/artifacts/status`),
        rerunTrack: (projectId: string, track: string) =>
            fetchApi<{ dispatched: boolean; run: ArtifactTrackRun }>(`/projects/${projectId}/artifacts/tracks/${track}/rerun`, {
                method: 'POST',
            }),
    },

    lexicon: {
        list: (projectId: string, params?: {
            page?: number;
            page_size?: number;
            scope?: string;
            scope_ref?: string;
            domain?: string;
            entry_kind?: 'concept' | 'symbol' | string;
            q?: string;
            analysis_version?: string;
        }) => {
            const searchParams = new URLSearchParams();
            if (params?.page) searchParams.set('page', String(params.page));
            if (params?.page_size) searchParams.set('page_size', String(params.page_size));
            if (params?.scope) searchParams.set('scope', params.scope);
            if (params?.scope_ref) searchParams.set('scope_ref', params.scope_ref);
            if (params?.domain) searchParams.set('domain', params.domain);
            if (params?.entry_kind) searchParams.set('entry_kind', params.entry_kind);
            if (params?.q) searchParams.set('q', params.q);
            if (params?.analysis_version) searchParams.set('analysis_version', params.analysis_version);
            const query = searchParams.toString();
            return fetchApi<LexiconListResponse>(`/projects/${projectId}/lexicon${query ? `?${query}` : ''}`);
        },
    },

    profile: {
        upload: async (projectId: string, file: File, name?: string) => {
            const formData = new FormData();
            formData.append('file', file);
            if (name) formData.append('name', name);
            const token = localStorage.getItem('token');
            const resp = await fetch(`${resolveApiBase()}/projects/${projectId}/profile/upload`, {
                method: 'POST',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: formData,
            });
            if (!resp.ok) {
                const body = await resp.json().catch(() => ({}));
                throw new ApiError(resp.status, (body as Record<string, string>).error || 'Upload failed', body);
            }
            return resp.json() as Promise<ProfileUploadResult>;
        },

        list: (projectId: string) =>
            fetchApi<ProfileListResponse>(`/projects/${projectId}/profile/list`),

        hotspots: (projectId: string, profileId: string) =>
            fetchApi<ProfileHotspotsResponse>(`/projects/${projectId}/profile/${profileId}/hotspots`),
    },

    workspace: {
        listDiagramSetBindings: (projectId: string) =>
            fetchApi<{ bindings: DiagramSetBinding[]; total: number }>(`/projects/${projectId}/workspace/diagram-sets`),

        bindDiagramSet: (projectId: string, diagramSetId: string) =>
            fetchApi<{ id: string }>(`/projects/${projectId}/workspace/diagram-sets`, {
                method: 'POST',
                body: JSON.stringify({ diagram_set_id: diagramSetId }),
            }),

        unbindDiagramSet: (projectId: string, bindingId: string) =>
            fetchApi<void>(`/projects/${projectId}/workspace/diagram-sets/${bindingId}`, {
                method: 'DELETE',
            }),
    },

    agent: {
        analyze: (projectId: string, data: { strategy: string; options?: Record<string, string> }) =>
            fetchApi<AgentSessionStart>(`/projects/${projectId}/agent/analyze`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        // ADR 0015 切片 4：code-agent 接入共享 Composer。
        // 结构化 @ 引用 + arm 的 / 命令为加法字段，老调用（仅 query）行为不变。
        // 线上形状对齐冻结契约（03 §A.2）：references:[{kind,id,label}]、command:{skill_slug,builtin}。
        ask: (
            projectId: string,
            data: {
                query: string
                options?: Record<string, string>
                references?: ComposerReference[]
                command?: ComposerCommand
                // ADR 0016 §五：客户端 mint 的真 UUID 会话身份（仿 Draw）。带上则后端开启
                // 跨轮记忆；缺省则单轮（零回归）。
                conversationId?: string
            },
        ) => {
            const body: Record<string, unknown> = { query: data.query }
            if (data.options) body.options = data.options
            if (data.references && data.references.length) {
                body.references = data.references.map((r) => ({ kind: r.kind, id: r.id, label: r.label }))
            }
            if (data.command) {
                const cmd: Record<string, string> = {}
                if (data.command.skillSlug) cmd.skill_slug = data.command.skillSlug
                if (data.command.builtin) cmd.builtin = data.command.builtin
                if (Object.keys(cmd).length) body.command = cmd
            }
            if (data.conversationId) body.conversation_id = data.conversationId
            return fetchApi<AgentSessionStart>(`/projects/${projectId}/agent/ask`, {
                method: 'POST',
                body: JSON.stringify(body),
            })
        },

        getSession: (sessionId: string) =>
            fetchApi<AgentSession>(`/agent/sessions/${sessionId}`),

        getSteps: (sessionId: string) =>
            fetchApi<{ steps: AgentStep[] }>(`/agent/sessions/${sessionId}/steps`),

        cancel: (sessionId: string) =>
            fetchApi<{ status: string }>(`/agent/sessions/${sessionId}/cancel`, {
                method: 'POST',
            }),

        listActiveSessions: () =>
            fetchApi<{ sessions: AgentSession[] }>('/agent/sessions/active'),

        // Skill CRUD + run (unified — task 202605200632-unify-skill-set)
        runSkill: (projectId: string, data: {
            skill: string;
            goal?: string;
            source_job_id?: string;
            output_language?: string;
            parent_artifact_id?: string;
            options?: Record<string, string>;
        }) =>
            fetchApi<AgentSessionStart & { skill?: string }>(`/projects/${projectId}/agent/run`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        listSkills: () =>
            fetchApi<{ skills: Skill[] }>('/agent/skills'),

        getSkill: (slug: string) =>
            fetchApi<Skill>(`/agent/skills/${slug}`),

        createSkill: (data: Partial<Skill> & { name: string }) =>
            fetchApi<Skill>('/agent/skills', { method: 'POST', body: JSON.stringify(data) }),

        updateSkill: (id: string, data: Record<string, unknown>) =>
            fetchApi<Skill>(`/agent/skills/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

        deleteSkill: (id: string) =>
            fetchApi<{ status: string }>(`/agent/skills/${id}`, { method: 'DELETE' }),

        copySkill: (id: string, data: { name: string; slug?: string; project_id?: string }) =>
            fetchApi<Skill>(`/agent/skills/${id}/copy`, { method: 'POST', body: JSON.stringify(data) }),

        listTools: () =>
            fetchApi<{ tools: ToolInfo[] }>('/agent/tools'),

        /** Get detailed metadata for a single tool (enhanced Tool interface). */
        getToolDetail: (name: string) =>
            fetchApi<ToolMeta>(`/agent/tools/${name}`),

        /** Get the agent execution tree for a session (sub-agent hierarchy). */
        getAgentTree: (sessionId: string) =>
            fetchApi<{ agents: AgentNode[] }>(`/agent/sessions/${sessionId}/agents`),

        /** Get the raw message history for a session. */
        getMessages: (sessionId: string) =>
            fetchApi<{ messages: { role: string; content: unknown[] }[] }>(`/agent/sessions/${sessionId}/messages`),

        /** Manually trigger context compression for a session. */
        compactSession: (sessionId: string) =>
            fetchApi<{ strategy: string; before_tokens: number; after_tokens: number }>(
                `/agent/sessions/${sessionId}/compact`, { method: 'POST' }
            ),

        saveSessionAsSkill: (sessionId: string, data: { name: string; slug?: string; description?: string; icon?: string; color?: string }) =>
            fetchApi<Skill>(`/agent/sessions/${sessionId}/save-as-deck`, { method: 'POST', body: JSON.stringify(data) }),

        saveQAAsSkill: (data: { name: string; slug?: string; description?: string; question: string; allowed_tools?: string[]; icon?: string; color?: string }) =>
            fetchApi<Skill>('/agent/skills/from-qa', { method: 'POST', body: JSON.stringify(data) }),

        listSessions: (projectId: string) =>
            fetchApi<{ sessions: AgentSession[] }>(`/projects/${projectId}/agent/sessions`),

        // Memory CRUD
        listMemories: (projectId: string) =>
            fetchApi<{ memories: AgentMemoryEntry[] }>(`/projects/${projectId}/agent/memory`),

        createMemory: (projectId: string, data: { type: string; title: string; content: string; tags?: string[] }) =>
            fetchApi<{ memory: AgentMemoryEntry }>(`/projects/${projectId}/agent/memory`, {
                method: 'POST', body: JSON.stringify(data),
            }),

        deleteMemory: (projectId: string, memoryId: string) =>
            fetchApi<{ status: string }>(`/projects/${projectId}/agent/memory/${memoryId}`, {
                method: 'DELETE',
            }),

        // Workbench endpoints
        getConfig: () =>
            fetchApi<AgentConfigResponse>('/agent/config'),

        updateGenerationConfig: (data: RuntimeGenerationConfigPatch) =>
            fetchApi<{ status: string; config: AgentConfigResponse }>('/agent/config/generation', {
                method: 'PUT', body: JSON.stringify(data),
            }),

        updateEmbeddingConfig: (data: RuntimeEmbeddingConfigPatch) =>
            fetchApi<{ status: string; config: AgentConfigResponse }>('/agent/config/embedding', {
                method: 'PUT', body: JSON.stringify(data),
            }),

        updateFlag: (key: string, value: unknown) =>
            fetchApi<{ status: string; key: string; value: unknown }>('/agent/flags', {
                method: 'PUT', body: JSON.stringify({ key, value }),
            }),

        listAllMemories: (params?: { scope?: MemoryScope | 'all'; kind?: MemoryKind | 'all'; source?: MemorySource | 'all'; project_id?: string; limit?: number }) => {
            const search = new URLSearchParams()
            if (params?.scope && params.scope !== 'all') search.set('scope', params.scope)
            if (params?.kind && params.kind !== 'all') search.set('kind', params.kind)
            if (params?.source && params.source !== 'all') search.set('source', params.source)
            if (params?.project_id) search.set('project_id', params.project_id)
            if (params?.limit) search.set('limit', String(params.limit))
            const query = search.toString()
            return fetchApi<{ memories: AgentMemoryEntry[] }>(`/agent/memory${query ? `?${query}` : ''}`)
        },

        promoteMemory: (memoryId: string) =>
            fetchApi<{ status: string }>(`/agent/memory/${memoryId}/promote`, { method: 'POST' }),

        deleteAnyMemory: (memoryId: string) =>
            fetchApi<{ status: string }>(`/agent/memory/${memoryId}`, { method: 'DELETE' }),

        getStrategy: (name: string) =>
            fetchApi<AgentStrategyDetail>(`/agent/strategies/${name}`),

        // Multi-LLM provider endpoints
        listProviders: () =>
            fetchApi<ProvidersResponse>('/agent/providers'),

        getProviderBindings: () =>
            fetchApi<ProviderBindingsResponse>('/agent/provider-bindings'),

        updateProviderBindings: (bindings: Record<string, string>) =>
            fetchApi<{ status: string; bindings: Record<string, BindingDetail> }>('/agent/provider-bindings', {
                method: 'PUT', body: JSON.stringify(bindings),
            }),

        // Per-Tool LLM routing
        getToolRoutes: () =>
            fetchApi<ToolRoutesResponse>('/agent/tool-routes'),

        updateToolRoutes: (routes: Record<string, string>) =>
            fetchApi<{ status: string; routes: Record<string, BindingDetail> }>('/agent/tool-routes', {
                method: 'PUT', body: JSON.stringify(routes),
            }),

        stream: async function* (sessionId: string): AsyncGenerator<{ event: string; data: unknown }> {
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
            const headers: HeadersInit = {
                'Accept': 'text/event-stream',
            };
            if (token) {
                (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
            }
            const response = await fetch(`${resolveApiBase()}/agent/sessions/${sessionId}/stream`, {
                headers,
            });
            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: 'Unknown error' }));
                throw new ApiError(response.status, error.error || 'Stream failed', error);
            }
            const reader = response.body?.getReader();
            if (!reader) return;
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';
                let currentEvent = '';
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim();
                    } else if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        try {
                            yield { event: currentEvent, data: JSON.parse(data) };
                        } catch {
                            yield { event: currentEvent, data };
                        }
                        currentEvent = '';
                    }
                }
            }
        },
    },

    cody: {
        // references[]/command 是切片 3（Cody）携带的共享 Composer 结构化负载
        // （ADR 0015 §三-bis）。kind 字符串 = ReferenceKind 枚举；command 用后端
        // snake_case（skill_slug / builtin）。两者均加法式可选，老调用不传不破坏。
        chat: (data: {
            message: string
            conversation_id?: string
            page_context?: string
            references?: Array<{ kind: string; id: string; label?: string }>
            command?: { skill_slug?: string; builtin?: string }
        }) =>
            fetchApi<{ session_id: string; conversation_id: string; status: string }>('/cody/chat', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        listConversations: () =>
            fetchApi<{ conversations: CodyConversation[] }>('/cody/conversations'),

        getConversation: (id: string) =>
            fetchApi<{ conversation: CodyConversation; messages: CodyMessage[] }>(`/cody/conversations/${id}`),

        deleteConversation: (id: string) =>
            fetchApi<{ status: string }>(`/cody/conversations/${id}`, { method: 'DELETE' }),

        cancel: (convId: string, sessionId: string) =>
            fetchApi<{ status: string }>(`/cody/conversations/${convId}/cancel/${sessionId}`, { method: 'POST' }),

        stream: async function* (sessionId: string) {
            const base = resolveApiBase();
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
            const resp = await fetch(`${base}/cody/stream/${sessionId}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!resp.ok || !resp.body) return;
            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let currentEvent = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim();
                    } else if (line.startsWith('data: ') && currentEvent) {
                        const data = line.slice(6);
                        try {
                            yield { event: currentEvent, data: JSON.parse(data) };
                        } catch {
                            yield { event: currentEvent, data };
                        }
                        currentEvent = '';
                    }
                }
            }
        },

        // —— 公共/匿名链路（未登录"公共客服"，后端 /cody/public/*，无需鉴权）——
        publicChat: (data: {
            message: string
            page_context?: string
            references?: Array<{ kind: string; id: string; label?: string }>
            command?: { skill_slug?: string; builtin?: string }
        }) =>
            fetchApi<{ session_id: string; status: string }>('/cody/public/chat', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        publicStream: async function* (sessionId: string) {
            const base = resolveApiBase();
            const resp = await fetch(`${base}/cody/public/stream/${sessionId}`, {});
            if (!resp.ok || !resp.body) return;
            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let currentEvent = '';
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';
                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        currentEvent = line.slice(7).trim();
                    } else if (line.startsWith('data: ') && currentEvent) {
                        const data = line.slice(6);
                        try {
                            yield { event: currentEvent, data: JSON.parse(data) };
                        } catch {
                            yield { event: currentEvent, data };
                        }
                        currentEvent = '';
                    }
                }
            }
        },
    },

    // ---------- 图范式（Diagram Paradigm）API ----------
    // task 202606012100-phase-c-aggregation：Slice 2 后端 + Slice 3 绑定/消费
    diagramParadigms: {
        /**
         * 列出用户可见的图范式（system + 自己的）。
         * engine 可选过滤：只返回指定引擎的图范式（@图范式 选择器用）。
         */
        list: (opts?: { engine?: string }) => {
            const params = opts?.engine ? `?engine=${encodeURIComponent(opts.engine)}` : ''
            return fetchApi<{ paradigms: DiagramParadigmListItem[]; total: number }>(`/diagram-paradigms${params}`)
        },

        get: (id: string) =>
            fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}`),

        create: (data: {
            name: string;
            slug?: string;
            description?: string;
            /** engine 必填（engine-bound 硬维度）*/
            engine: string;
            body_markdown?: string;
        }) =>
            fetchApi<DiagramParadigmDetail>('/diagram-paradigms', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        createVersion: (id: string, data: { body_markdown?: string; set_default?: boolean }) =>
            fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/versions`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        setDefaultVersion: (id: string, versionId: string) =>
            fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/default-version`, {
                method: 'POST',
                body: JSON.stringify({ version_id: versionId }),
            }),

        publish: (id: string) =>
            fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/publish`, {
                method: 'POST',
            }),

        unpublish: (id: string) =>
            fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/unpublish`, {
                method: 'POST',
            }),

        archive: (id: string) =>
            fetchApi<void>(`/diagram-paradigms/${id}/archive`, { method: 'POST' }),

        /** 蒸馏：source_diagram_ids 所有图必须与 engine 同引擎（硬校验）。*/
        distill: (data: DiagramParadigmDistillRequest) =>
            fetchApi<DiagramParadigmDistillResponse>('/diagram-paradigms/distill', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        /**
         * Fork 一个 public/system 图范式到当前用户（ADR 0014 §一 §3，Slice 4）。
         * 只允许 fork public/system；非 public 返回 404；重复 fork 返回 409。
         * 成功后返回新建的 owned private 图范式详情。
         */
        fork: (id: string) =>
            fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/fork`, {
                method: 'POST',
            }),
    },

    // ---------- DiagramSet↔图范式 绑定 API（ADR 0014 §一 §6，Slice 3）----------
    diagramParadigmBinding: {
        /** GET /diagrams/:id/paradigm — 查询当前绑定状态 */
        get: (diagramSetId: string) =>
            fetchApi<DiagramParadigmBindingResponse>(`/diagrams/${diagramSetId}/paradigm`),

        /**
         * PUT /diagrams/:id/paradigm — 设置或解绑。
         * paradigm_version_id 为 null / undefined 时解绑。
         * 引擎不一致时后端返回 400。
         */
        set: (diagramSetId: string, paradigmVersionId: string | null) =>
            fetchApi<DiagramParadigmBindingResponse>(`/diagrams/${diagramSetId}/paradigm`, {
                method: 'PUT',
                body: JSON.stringify({ paradigm_version_id: paradigmVersionId }),
            }),

        /** POST /diagrams/:id/paradigm/upgrade — 升级绑定到默认版本 */
        upgrade: (diagramSetId: string) =>
            fetchApi<DiagramParadigmBindingResponse>(`/diagrams/${diagramSetId}/paradigm/upgrade`, {
                method: 'POST',
            }),
    },

    // ---------- 对话 Composer（@ 引用 / 命令）候选 + 命令 API ----------
    // ADR 0015 + task 202606030216-composer-mention-slash 03-design.md §A.3 / §A.4。
    //
    // 候选端点统一约定：`?q=&page_size=`，各 kind 的 fetcher 明确传入可见范围。
    // 默认仍以 scope=mine 坐实 Fork-first；Cody 的 diagram_set 额外拉
    // source_kind=builtin 的平台内置资源，file 走当前用户拥有的 Space markdown。
    // Track B（后端）正为各端点补 `q` / scope 过滤；前端按契约直接编码，老后端忽略
    // 未知 query 参数也不破坏（加法式兼容）。
    composer: {
        /**
         * codeset 候选 → GET /projects?q=&page_size=&scope=mine。
         * projects 列表返回 `{projects:[...]}`，这里归一到 {items}。
         */
        candidatesCodeset: (params: { q?: string; page_size?: number }) => {
            const qs = new URLSearchParams()
            if (params.q) qs.set('q', params.q)
            if (params.page_size) qs.set('page_size', String(params.page_size))
            qs.set('scope', 'mine')
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ projects: Project[]; total: number }>(`/projects${query}`)
        },

        /** diagram_set 候选 → GET /diagrams?q=&engine=&page_size=&scope=&source_kind=。已支持 q + scope。 */
        candidatesDiagramSet: (params: {
            q?: string
            engine?: string
            page_size?: number
            scope?: 'mine' | 'public'
            source_kind?: 'builtin' | 'user' | 'ai_generated'
        }) => {
            const qs = new URLSearchParams()
            if (params.q) qs.set('q', params.q)
            if (params.engine) qs.set('engine', params.engine)
            if (params.page_size) qs.set('page_size', String(params.page_size))
            if (params.source_kind) qs.set('source_kind', params.source_kind)
            qs.set('scope', params.scope ?? 'mine')
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ items: DiagramSetDetail[]; total: number }>(`/diagrams${query}`)
        },

        /**
         * document 候选 → GET /documents?q=&page_size=&scope=mine。
         * Track B 在此端点补 `q`；返回 `{documents:[...]}`，归一到 {items}。
         */
        candidatesDocument: (params: { q?: string; page_size?: number }) => {
            const qs = new URLSearchParams()
            if (params.q) qs.set('q', params.q)
            if (params.page_size) qs.set('page_size', String(params.page_size))
            qs.set('scope', 'mine')
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ documents: DocumentItem[]; total: number }>(`/documents${query}`)
        },

        /**
         * writing_paradigm 候选 → GET /doc-creation/templates?q=&page_size=&scope=mine。
         * Track B 在此端点补 `q`；返回 `{templates:[...]}`，归一到 {items}。
         */
        candidatesWritingParadigm: (params: { q?: string; page_size?: number }) => {
            const qs = new URLSearchParams()
            if (params.q) qs.set('q', params.q)
            if (params.page_size) qs.set('page_size', String(params.page_size))
            qs.set('scope', 'mine')
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ templates: DocCreationTemplateVersion[]; total: number }>(
                `/doc-creation/templates${query}`,
            )
        },

        /**
         * diagram_paradigm 候选 → GET /diagram-paradigms?engine=&q=&page_size=&scope=mine。
         * Track B 在此端点补 `q`（已支持 engine）；返回 `{paradigms:[...]}`。
         */
        candidatesDiagramParadigm: (params: { q?: string; engine?: string; page_size?: number }) => {
            const qs = new URLSearchParams()
            if (params.q) qs.set('q', params.q)
            if (params.engine) qs.set('engine', params.engine)
            if (params.page_size) qs.set('page_size', String(params.page_size))
            qs.set('scope', 'mine')
            const query = qs.toString() ? `?${qs.toString()}` : ''
            return fetchApi<{ paradigms: DiagramParadigmListItem[]; total: number }>(
                `/diagram-paradigms${query}`,
            )
        },

        /**
         * symbol 候选（codeset 内代码符号）→ 复用 graph catalog
         * GET /projects/:id/graph/catalog?type=&search=&page_size=。
         * 切片 5：无需后端新端点；catalog 已支持 `search` 模糊匹配，返回
         * `{items:[{element_id,name,qualified_name,file,start_line}]}`。
         * `type` 默认取 Function（最常被 @ 的符号类型）；caller 可覆盖。
         */
        candidatesSymbol: (params: { projectId: string; q?: string; type?: string; page_size?: number }) => {
            const search = new URLSearchParams()
            search.set('type', params.type || 'Function')
            if (params.q) search.set('search', params.q)
            if (params.page_size) search.set('page_size', String(params.page_size))
            return fetchApi<CatalogEntitiesResponse>(
                `/projects/${params.projectId}/graph/catalog?${search.toString()}`,
            )
        },

        /**
         * file 候选（codeset 内文件）→ 复用 GET /projects/:id/files/tree。
         * 切片 5：无需后端新端点；前端把 FileNode 树拍平为文件列表，按 path
         * 子串过滤 + 截取 page_size。
         */
        candidatesFile: (params: { projectId: string; q?: string; page_size?: number }) => {
            return fetchApi<FileTreeResponse>(`/projects/${params.projectId}/files/tree`).then((res) => {
                const files: { path: string; name: string }[] = []
                const walk = (node: FileNode) => {
                    if (node.type === 'file') {
                        const name = node.path.split('/').pop() || node.path
                        files.push({ path: node.path, name })
                    }
                    node.children?.forEach(walk)
                }
                if (res.root) walk(res.root)
                const q = (params.q ?? '').toLowerCase()
                const filtered = q ? files.filter((f) => f.path.toLowerCase().includes(q)) : files
                return filtered.slice(0, params.page_size ?? 20)
            })
        },

        /**
         * `/` 领域命令来源 → GET /agent/skills?target_type=<draw|document|codeset>&engine=&scope=available。
         * Track B 在 ListSkills 上补 target_type / engine / scope 过滤（按 §A.4）。
         * 返回 `{skills:[...]}`，与既有 listSkills 同形。
         */
        skillCommands: (params: { target_type: string; engine?: string; scope?: string }) => {
            const qs = new URLSearchParams()
            qs.set('target_type', params.target_type)
            if (params.engine) qs.set('engine', params.engine)
            qs.set('scope', params.scope ?? 'available')
            return fetchApi<{ skills: Skill[] }>(`/agent/skills?${qs.toString()}`)
        },
    },
};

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

export interface ProfileUploadResult {
    id: string;
    name: string;
    type: string;
    samples: number;
}

export interface ProfileSummary {
    id: string;
    name: string;
    type: string;
    samples: number;
    duration: number;
    created_at: string;
}

export interface ProfileListResponse {
    profiles: ProfileSummary[];
}

export interface ProfileHotspotEntry {
    function: string;
    flat_samples: number;
    cum_samples: number;
    flat_percent: number;
    cum_percent: number;
    matched_node_id?: string;
}

export interface ProfileHotspotsResponse {
    profile_id: string;
    profile_name: string;
    profile_type: string;
    total_samples: number;
    hotspots: ProfileHotspotEntry[];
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

export default api;
