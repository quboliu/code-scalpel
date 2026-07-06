// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: doc-creation
import type { DocumentItem } from './documents';
import type { SpaceItem, SpaceRevision } from './space';
import type { DiagramSetDetail, DiagramSetVersion } from './diagram-sets';

export interface SourceDocumentItem {
    id: string;
    title: string;
    tags: string[];
    word_count: number;
    summary: string;
    updated_at: string;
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
