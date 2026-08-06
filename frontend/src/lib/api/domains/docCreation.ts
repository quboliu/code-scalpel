import { fetchApi } from '../_client'
import type { ComposerReference } from '@/components/composer/types'
import type { DiscoverProjectsResponse, DLPDraftResponse, DocCreationApplyProposalResponse, DocCreationCollaborator, DocCreationDocumentResponse, DocCreationDraftsResponse, DocCreationGenerateResponse, DocCreationPlan, DocCreationPreset, DocCreationProposal, DocCreationProposalTrace, DocCreationPublishResponse, DocCreationRevision, DocCreationSaveDiagramAssetResponse, DocCreationUsePresetResponse, DocumentCommentThread, DocumentItem, DocWebSnapshot, ParadigmReference, WebSearchPlanResponse } from '../types'

export const docCreationApi = {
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
        paradigm_references?: ParadigmReference[];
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
        paradigm_references: ParadigmReference[];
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
}
