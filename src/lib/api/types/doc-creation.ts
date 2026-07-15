// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: doc-creation
import type { components } from '@/lib/api-types.gen';
import type { DocumentItem } from './documents';
import type { SpaceItem, SpaceRevision } from './space';
import type { DiagramSetDetail, DiagramSetVersion } from './diagram-sets';
import type { ResolvedParadigmReference } from './paradigms';

export type SourceDocumentItem = components['schemas']['SourceDocumentResponse'];

export type DocCreationRevision = components['schemas']['DocumentRevisionResponse'];

// TODO(codegen): gen 对应 DocumentResponse 内嵌 DocumentItemResponse，
// 该 schema 缺 bound_template_version_id / forked_from_id / forked_from_version_id 三个字段
// （本项目 DocumentItem 手写类型里有，且 tags 在 gen 里被编码成裸对象而非 string[]）。
// 保留手写，继续引用 documents.ts 的 DocumentItem。
export interface DocCreationDocumentResponse {
    document: DocumentItem;
    current_revision?: DocCreationRevision;
}

// TODO(codegen): /doc-creation/drafts 列表端点在 openapi.yaml 里没有对应的容器 schema
// （只有单条 Draft 相关的 Request/Response），保留手写。
export interface DocCreationDraftsResponse {
    documents?: DocumentItem[]
    drafts: DocumentItem[];
    total: number;
}

export type DocCreationProposal = components['schemas']['DocumentChangeProposalResponse'];

export type DocCreationPlan = components['schemas']['DocCreationPlanResponse'];

export type DocCreationPreset = components['schemas']['DocCreationPresetResponse'];

export type DocCreationUsePresetResponse = components['schemas']['UsePresetResponse'];

export type DocCreationCollaborator = components['schemas']['DocumentCollaboratorResponse'];

export type DocumentComment = components['schemas']['DocumentCommentResponse'];

export type DocumentCommentThread = components['schemas']['DocumentCommentThreadResponse'];

export type DocCreationTemplateVersion = components['schemas']['TemplateVersionResponse'];

export type DocCreationDocumentTemplate = components['schemas']['DocumentTemplateResponse'];

export type CreateTemplateFromDraftResponse = components['schemas']['CreateTemplateFromDraftResponse'];

export type DLPScanRun = components['schemas']['DLPScanRunResponse'];

export type DLPFinding = components['schemas']['DLPFindingResponse'];

export type DLPDraftResponse = components['schemas']['DLPDraftResponse'];

export type DocWebSearchRun = components['schemas']['DocWebSearchRunResponse'];

export type DocWebSnapshot = components['schemas']['DocWebSnapshotResponse'];

// --- ParadigmDoc 富结构（谋篇布局 / 格式规范 / 论证范式等）---
// TODO(codegen): gen 的 ParadigmDoc schema 是 `{[key: string]: unknown}`（后端 openapi 生成器
// 把这个深层嵌套的 Go 结构体收敛成了 free-form object，未展开成 ~11 个子 schema）。
// src/components/doc-collection/paradigmMarkdown.ts 的 paradigmToMarkdown() 深度依赖
// guidance / structure_paradigm / format_rules / reasoning_pattern / outline / agent_meta
// 各子字段，直接别名会丢光这些字段的类型信息，保留手写富结构。
// 凡是嵌套 ParadigmDoc 的容器类型（ParadigmVersion / ParadigmListItem / ParadigmDetail /
// DistillParadigmVersion / DistillParadigmResponse / ParadigmTurnResponse）同理保留手写。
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

export type WebSearchPlanResponse = components['schemas']['WebSearchPlanResponse'];

export type ProjectDiscoveryCandidate = components['schemas']['ProjectDiscoveryCandidateResponse'];

export type DiscoverProjectsResponse = components['schemas']['DiscoverProjectsResponse'];

// TODO(codegen): 对应 gen ParadigmVersionResponse，其 `paradigm` 字段指向 gen 的 blob 版
// ParadigmDoc（见上），保留手写以维持 paradigm 字段的富类型。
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

// TODO(codegen): 对应 gen DocumentTemplateResponse 缺 forked_from_id / forked_from_version_id
// 两个字段（与 diagram-paradigms.ts 里记录的同款后端 gap 一致），保留手写。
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

export type BoundParadigmSummary = components['schemas']['DocCollectionBoundTemplateSummary'];

export type BoundParadigmDocument = components['schemas']['BoundParadigmDocumentResponse'];

// TODO(codegen): 对应 gen DistillParadigmVersionResponse，其 paradigm_json 字段是 blob（见上），
// 保留手写以维持 paradigm_json 的富类型。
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

// TODO(codegen): 对应 gen DistillParadigmResponse，其 paradigm 字段是 blob（见上），保留手写。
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

export type ParadigmTurnRequest = components['schemas']['ParadigmTurnRequest'];

// TODO(codegen): 对应 gen ParadigmTurnResponse，其 candidate_paradigm 字段是 blob（见上），保留手写。
export interface ParadigmTurnResponse {
    assistant_text: string;
    candidate_markdown: string;
    candidate_paradigm?: ParadigmDoc;
    selected_sources?: ParadigmTurnSelectedSource[];
}

// TODO(codegen): 对应 gen GeneratePlanResponse，其 document 字段用 gen DocumentResponse
// （nested DocumentItemResponse 有字段缺口，见 DocCreationDocumentResponse 的说明），
// 保留手写以维持 document 字段引用本文件的 DocCreationDocumentResponse。
export interface DocCreationGenerateResponse {
    plan: DocCreationPlan;
    document: DocCreationDocumentResponse;
    proposal: DocCreationProposal;
    resolved_references: ResolvedParadigmReference[];
}

// TODO(codegen): 同上，gen ApplyProposalResponse.document 同样缺口，保留手写。
export interface DocCreationApplyProposalResponse {
    proposal: DocCreationProposal;
    revision: DocCreationRevision;
    document: DocCreationDocumentResponse;
}

// TODO(codegen): 同上，gen PublishDraftResponse.document 同样缺口，且 space_item 用的是
// PublishedSpaceItemResponse（与 space.ts 手写 SpaceItem 不是同一形状），保留手写。
export interface DocCreationPublishResponse {
    document: DocCreationDocumentResponse;
    revision: DocCreationRevision;
    space_item: SpaceItem;
    space_revision: SpaceRevision;
}

export type DocCreationDiagramBlock = components['schemas']['ProposalDiagramBlockResponse'];

// TODO(codegen): 对应 gen SaveProposalDiagramAssetResponse，其 diagram_set 字段用的是 gen
// DiagramAssetResponse，而不是 diagram-sets.ts 手写保留的 DiagramSetDetail，保留手写以保持
// 与 diagram-sets.ts 现有选择一致。
export interface DocCreationSaveDiagramAssetResponse {
    proposal: DocCreationProposal;
    diagram_set: DiagramSetDetail;
    diagram_set_version: DiagramSetVersion;
    diagram_block: DocCreationDiagramBlock;
}

export type DocCreationTraceSession = components['schemas']['DocCreationTraceSessionResponse'];

export type DocCreationTraceStep = components['schemas']['DocCreationTraceStepResponse'];

export type DocCreationTraceEvent = components['schemas']['DocCreationTraceEventResponse'];

export type DocCreationTraceEdge = components['schemas']['DocCreationTraceEdgeResponse'];

export type DocCreationProposalTrace = components['schemas']['ProposalTraceResponse'];
