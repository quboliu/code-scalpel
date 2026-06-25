package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type CreatePlanRequest struct {
	Goal                      string          `json:"goal" binding:"required"`
	TargetDocumentID          *string         `json:"target_document_id" binding:"omitempty,uuid"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          []string        `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id" binding:"omitempty,uuid"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`

	// References 是共享 Composer 发出的结构化 @ 引用（ADR 0015 §四 + 03 §A.2 冻结契约）。
	// doc 表面只用 codeset / diagram_set / writing_paradigm 三种；CreatePlan 会把它们
	// 折叠进上面的 SourceProjectIDs / DocumentTemplateVersionID / PlanJSON.diagram_set_ids
	// （applyComposerContextToPlanReq），再走既有 owner 校验链。加法式向后兼容：老客户端
	// 不传则行为不变。
	References []Reference `json:"references,omitempty"`

	// Command 是本轮 / 命令调用（arm-the-turn，ADR 0015 §八）。skill_slug 非空时
	// CreatePlan 载入该 skill 的 prompt 拌进 goal（freeform 引擎只认 goal）。
	Command *CommandInvocation `json:"command,omitempty"`
}

type UpdatePlanRequest struct {
	Goal                      *string          `json:"goal"`
	TargetDocumentID          *string          `json:"target_document_id"`
	OutputLanguage            *string          `json:"output_language"`
	SourceProjectIDs          *[]string        `json:"source_project_ids"`
	DocumentTemplateVersionID *string          `json:"document_template_version_id"`
	ApplyMode                 *string          `json:"apply_mode"`
	WebPolicy                 *string          `json:"web_policy"`
	OperationIntent           *string          `json:"operation_intent"`
	PlanJSON                  *json.RawMessage `json:"plan_json"`
}

type CreatePresetRequest struct {
	FromPlanID                *string         `json:"from_plan_id" binding:"omitempty,uuid"`
	Name                      string          `json:"name" binding:"required,min=1,max=255"`
	Description               string          `json:"description"`
	Goal                      string          `json:"goal"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          []string        `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id" binding:"omitempty,uuid"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`
	Tags                      []string        `json:"tags"`
}

type UsePresetRequest struct {
	TargetDocumentID *string `json:"target_document_id" binding:"omitempty,uuid"`
}

type DocumentChangeProposalResponse struct {
	ID                string          `json:"id"`
	DocumentID        string          `json:"document_id"`
	BaseRevisionID    *string         `json:"base_revision_id,omitempty"`
	SessionID         *string         `json:"session_id,omitempty"`
	PlanID            *string         `json:"plan_id,omitempty"`
	Status            string          `json:"status"`
	OperationType     string          `json:"operation_type"`
	PatchJSON         json.RawMessage `json:"patch_json"`
	PreviewMarkdown   string          `json:"preview_markdown"`
	Summary           string          `json:"summary,omitempty"`
	EvidenceRefs      json.RawMessage `json:"evidence_refs"`
	CreatedBy         string          `json:"created_by"`
	AppliedRevisionID *string         `json:"applied_revision_id,omitempty"`
	CreatedAt         string          `json:"created_at"`
	UpdatedAt         string          `json:"updated_at"`
}

type DocCreationPresetResponse struct {
	ID                        string          `json:"id"`
	UserID                    string          `json:"user_id"`
	Name                      string          `json:"name"`
	Description               string          `json:"description,omitempty"`
	Goal                      string          `json:"goal"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`
	Tags                      json.RawMessage `json:"tags"`
	LastUsedAt                *string         `json:"last_used_at,omitempty"`
	CreatedAt                 string          `json:"created_at"`
	UpdatedAt                 string          `json:"updated_at"`
}

type ListPresetsResponse struct {
	Presets []DocCreationPresetResponse `json:"presets"`
	Total   int64                       `json:"total"`
}

type UsePresetResponse struct {
	Preset DocCreationPresetResponse `json:"preset"`
	Plan   DocCreationPlanResponse   `json:"plan"`
}

type ListProposalsResponse struct {
	Proposals []DocumentChangeProposalResponse `json:"proposals"`
	Total     int64                            `json:"total"`
}

type DocCreationPlanResponse struct {
	ID                        string          `json:"id"`
	UserID                    string          `json:"user_id"`
	TargetDocumentID          *string         `json:"target_document_id,omitempty"`
	Status                    string          `json:"status"`
	Goal                      string          `json:"goal"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`
	CreatedAt                 string          `json:"created_at"`
	UpdatedAt                 string          `json:"updated_at"`
}

type GeneratePlanResponse struct {
	Plan     DocCreationPlanResponse        `json:"plan"`
	Document DocumentResponse               `json:"document"`
	Proposal DocumentChangeProposalResponse `json:"proposal"`
}

type ApplyProposalResponse struct {
	Proposal DocumentChangeProposalResponse `json:"proposal"`
	Revision DocumentRevisionResponse       `json:"revision"`
	Document DocumentResponse               `json:"document"`
}

func toProposalResponse(p *models.DocumentChangeProposal) DocumentChangeProposalResponse {
	if p == nil {
		return DocumentChangeProposalResponse{}
	}
	return DocumentChangeProposalResponse{
		ID:                p.ID.String(),
		DocumentID:        p.DocumentID.String(),
		BaseRevisionID:    uuidString(p.BaseRevisionID),
		SessionID:         uuidString(p.SessionID),
		PlanID:            uuidString(p.PlanID),
		Status:            p.Status,
		OperationType:     p.OperationType,
		PatchJSON:         rawOrDefault(p.PatchJSON, "{}"),
		PreviewMarkdown:   p.PreviewMarkdown,
		Summary:           p.Summary,
		EvidenceRefs:      rawOrDefault(p.EvidenceRefs, "[]"),
		CreatedBy:         p.CreatedBy.String(),
		AppliedRevisionID: uuidString(p.AppliedRevisionID),
		CreatedAt:         formatTime(p.CreatedAt),
		UpdatedAt:         formatTime(p.UpdatedAt),
	}
}

func toPlanResponse(p *models.DocCreationPlan) DocCreationPlanResponse {
	if p == nil {
		return DocCreationPlanResponse{}
	}
	return DocCreationPlanResponse{
		ID:                        p.ID.String(),
		UserID:                    p.UserID.String(),
		TargetDocumentID:          uuidString(p.TargetDocumentID),
		Status:                    p.Status,
		Goal:                      p.Goal,
		OutputLanguage:            p.OutputLanguage,
		SourceProjectIDs:          rawOrDefault(p.SourceProjectIDs, "[]"),
		DocumentTemplateVersionID: uuidString(p.DocumentTemplateVersionID),
		ApplyMode:                 p.ApplyMode,
		WebPolicy:                 p.WebPolicy,
		OperationIntent:           p.OperationIntent,
		PlanJSON:                  rawOrDefault(p.PlanJSON, "{}"),
		CreatedAt:                 formatTime(p.CreatedAt),
		UpdatedAt:                 formatTime(p.UpdatedAt),
	}
}

func toPresetResponse(p *models.DocCreationPreset) DocCreationPresetResponse {
	if p == nil {
		return DocCreationPresetResponse{}
	}
	return DocCreationPresetResponse{
		ID:                        p.ID.String(),
		UserID:                    p.UserID.String(),
		Name:                      p.Name,
		Description:               p.Description,
		Goal:                      p.Goal,
		OutputLanguage:            p.OutputLanguage,
		SourceProjectIDs:          rawOrDefault(p.SourceProjectIDs, "[]"),
		DocumentTemplateVersionID: uuidString(p.DocumentTemplateVersionID),
		ApplyMode:                 p.ApplyMode,
		WebPolicy:                 p.WebPolicy,
		OperationIntent:           p.OperationIntent,
		PlanJSON:                  rawOrDefault(p.PlanJSON, "{}"),
		Tags:                      rawOrDefault(p.Tags, "[]"),
		LastUsedAt:                timeString(p.LastUsedAt),
		CreatedAt:                 formatTime(p.CreatedAt),
		UpdatedAt:                 formatTime(p.UpdatedAt),
	}
}
