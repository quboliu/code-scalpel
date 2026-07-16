// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: doc-creation
import type { components } from '@/lib/api-types.gen';
import type { DocumentItem } from './documents';
import type { SpaceItem, SpaceRevision } from './space';
import type { DiagramSetDetail, DiagramSetVersion } from './diagram-sets';
import type { ResolvedParadigmReference } from './paradigms';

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

export type DLPScanRun = components['schemas']['DLPScanRunResponse'];

export type DLPFinding = components['schemas']['DLPFindingResponse'];

export type DLPDraftResponse = components['schemas']['DLPDraftResponse'];

export type DocWebSearchRun = components['schemas']['DocWebSearchRunResponse'];

export type DocWebSnapshot = components['schemas']['DocWebSnapshotResponse'];

export type WebSearchPlanResponse = components['schemas']['WebSearchPlanResponse'];

export type ProjectDiscoveryCandidate = components['schemas']['ProjectDiscoveryCandidateResponse'];

export type DiscoverProjectsResponse = components['schemas']['DiscoverProjectsResponse'];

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
