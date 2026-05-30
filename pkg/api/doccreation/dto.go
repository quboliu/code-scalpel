package doccreation

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	diagramsetapi "github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	doccollectionapi "github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
)

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

type CreateDocumentRequest struct {
	Title    string          `json:"title"`
	Markdown string          `json:"markdown"`
	Content  json.RawMessage `json:"content"`
	Tags     []string        `json:"tags"`
}

type UpdateDocumentRequest struct {
	Title    *string          `json:"title"`
	Markdown *string          `json:"markdown"`
	Content  *json.RawMessage `json:"content"`
	Summary  *string          `json:"summary"`
}

type RecoverDraftRevisionRequest struct {
	RevisionID string `json:"revision_id" binding:"required,uuid"`
}

type ForkDraftFromRevisionRequest struct {
	RevisionID string `json:"revision_id" binding:"required,uuid"`
	Title      string `json:"title"`
}

type PublishDraftRequest struct {
	ProjectID  string  `json:"project_id" binding:"required,uuid"`
	Path       string  `json:"path"`
	RevisionID *string `json:"revision_id" binding:"omitempty,uuid"`
	ProposalID *string `json:"proposal_id" binding:"omitempty,uuid"`
	Visibility string  `json:"visibility"`
	Overwrite  bool    `json:"overwrite"`
}

type SaveProposalDiagramAssetRequest struct {
	DiagramIndex int      `json:"diagram_index"`
	Name         string   `json:"name"`
	Description  string   `json:"description"`
	Tags         []string `json:"tags"`
}

type CreateTemplateFromDraftRequest struct {
	RevisionID  *string  `json:"revision_id" binding:"omitempty,uuid"`
	Name        string   `json:"name" binding:"required,min=1,max=255"`
	Slug        string   `json:"slug"`
	Description string   `json:"description"`
	Sanitize    bool     `json:"sanitize"`
	Tags        []string `json:"tags"`
}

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

type UpsertCollaboratorRequest struct {
	UserID string `json:"user_id" binding:"required,uuid"`
	Role   string `json:"role" binding:"omitempty,oneof=viewer commenter editor owner"`
}

type DocumentResponse struct {
	Document        doccollectionapi.DocumentResponse `json:"document"`
	CurrentRevision *DocumentRevisionResponse         `json:"current_revision,omitempty"`
}

type DocumentRevisionResponse struct {
	ID                        string          `json:"id"`
	DocumentID                string          `json:"document_id"`
	ParentRevisionID          *string         `json:"parent_revision_id,omitempty"`
	MarkdownSnapshot          string          `json:"markdown_snapshot"`
	ContentSnapshot           json.RawMessage `json:"content_snapshot"`
	PatchJSON                 json.RawMessage `json:"patch_json"`
	SessionID                 *string         `json:"session_id,omitempty"`
	ProposalID                *string         `json:"proposal_id,omitempty"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DiagramUsages             json.RawMessage `json:"diagram_usages"`
	ChangeKind                string          `json:"change_kind"`
	ApplyMode                 string          `json:"apply_mode"`
	Summary                   string          `json:"summary,omitempty"`
	CreatedBy                 string          `json:"created_by"`
	CreatedAt                 string          `json:"created_at"`
}

type ListRevisionsResponse struct {
	Revisions []DocumentRevisionResponse `json:"revisions"`
	Total     int64                      `json:"total"`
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

type DocumentCollaboratorResponse struct {
	ID         string `json:"id"`
	DocumentID string `json:"document_id"`
	UserID     string `json:"user_id"`
	Role       string `json:"role"`
	CreatedAt  string `json:"created_at"`
	UpdatedAt  string `json:"updated_at"`
}

type ListCollaboratorsResponse struct {
	Collaborators []DocumentCollaboratorResponse `json:"collaborators"`
	Total         int                            `json:"total"`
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

type PublishDraftResponse struct {
	Document      DocumentResponse           `json:"document"`
	Revision      DocumentRevisionResponse   `json:"revision"`
	SpaceItem     spaceapi.SpaceItemResponse `json:"space_item"`
	SpaceRevision spaceapi.RevisionResponse  `json:"space_revision"`
}

type ProposalDiagramBlockResponse struct {
	Index        int    `json:"index"`
	Title        string `json:"title"`
	Engine       string `json:"engine"`
	Source       string `json:"source"`
	DiagramSetID string `json:"diagram_set_id,omitempty"`
}

type SaveProposalDiagramAssetResponse struct {
	Proposal          DocumentChangeProposalResponse          `json:"proposal"`
	DiagramSet        diagramsetapi.DiagramSetResponse        `json:"diagram_set"`
	DiagramSetVersion diagramsetapi.DiagramSetVersionResponse `json:"diagram_set_version"`
	DiagramBlock      ProposalDiagramBlockResponse            `json:"diagram_block"`
}

type DocCreationTraceSessionResponse struct {
	ID             string  `json:"id"`
	Status         string  `json:"status"`
	Strategy       string  `json:"strategy,omitempty"`
	SkillID        *string `json:"skill_id,omitempty"`
	OutputLanguage string  `json:"output_language,omitempty"`
	StepCount      int     `json:"step_count"`
	Result         string  `json:"result,omitempty"`
	ErrorMessage   string  `json:"error_message,omitempty"`
	CreatedAt      string  `json:"created_at"`
	CompletedAt    *string `json:"completed_at,omitempty"`
}

type DocCreationTraceStepResponse struct {
	StepNumber       int    `json:"step_number"`
	StepType         string `json:"step_type"`
	ToolName         string `json:"tool_name,omitempty"`
	ToolInput        string `json:"tool_input,omitempty"`
	ToolOutput       string `json:"tool_output,omitempty"`
	Reasoning        string `json:"reasoning,omitempty"`
	DurationMs       int    `json:"duration_ms"`
	Status           string `json:"status"`
	PromptTokens     int    `json:"prompt_tokens"`
	CompletionTokens int    `json:"completion_tokens"`
	CreatedAt        string `json:"created_at"`
}

type ProposalTraceResponse struct {
	Proposal     DocumentChangeProposalResponse   `json:"proposal"`
	Session      *DocCreationTraceSessionResponse `json:"session,omitempty"`
	Steps        []DocCreationTraceStepResponse   `json:"steps"`
	EvidenceRefs json.RawMessage                  `json:"evidence_refs"`
}

type DocumentTemplateResponse struct {
	ID               string  `json:"id"`
	Slug             string  `json:"slug"`
	Name             string  `json:"name"`
	Description      string  `json:"description,omitempty"`
	Category         string  `json:"category,omitempty"`
	Visibility       string  `json:"visibility"`
	OwnerID          *string `json:"owner_id,omitempty"`
	DefaultVersionID *string `json:"default_version_id,omitempty"`
	Status           string  `json:"status"`
	CreatedAt        string  `json:"created_at"`
	UpdatedAt        string  `json:"updated_at"`
}

type TemplateVersionResponse struct {
	ID              string          `json:"id"`
	TemplateID      string          `json:"template_id"`
	TemplateSlug    string          `json:"template_slug"`
	TemplateName    string          `json:"template_name"`
	VersionNo       int             `json:"version_no"`
	BodyMarkdown    string          `json:"body_markdown"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	DiagramSlots    json.RawMessage `json:"diagram_slots"`
	SampleContext   json.RawMessage `json:"sample_context"`
	Status          string          `json:"status"`
	CreatedAt       string          `json:"created_at"`
	UpdatedAt       string          `json:"updated_at"`
}

type ListTemplatesResponse struct {
	Templates []TemplateVersionResponse `json:"templates"`
	Total     int64                     `json:"total"`
}

type CreateTemplateFromDraftResponse struct {
	Template        DocumentTemplateResponse `json:"template"`
	TemplateVersion TemplateVersionResponse  `json:"template_version"`
	Sanitized       bool                     `json:"sanitized"`
	RemovedMarkers  []string                 `json:"removed_markers"`
}

type templateVersionRecord struct {
	ID              uuid.UUID
	TemplateID      uuid.UUID
	TemplateSlug    string
	TemplateName    string
	VersionNo       int
	BodyMarkdown    string
	VariablesSchema string
	DiagramSlots    string
	SampleContext   string
	Status          string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

func toDocumentResponse(doc *models.Document, revision *models.DocumentRevision) DocumentResponse {
	res := DocumentResponse{
		Document: doccollectionapi.ToDocumentResponse(doc),
	}
	if revision != nil {
		rev := toRevisionResponse(revision)
		res.CurrentRevision = &rev
	}
	return res
}

func toRevisionResponse(r *models.DocumentRevision) DocumentRevisionResponse {
	if r == nil {
		return DocumentRevisionResponse{}
	}
	return DocumentRevisionResponse{
		ID:                        r.ID.String(),
		DocumentID:                r.DocumentID.String(),
		ParentRevisionID:          uuidString(r.ParentRevisionID),
		MarkdownSnapshot:          r.MarkdownSnapshot,
		ContentSnapshot:           rawOrDefault(r.ContentSnapshot, "{}"),
		PatchJSON:                 rawOrDefault(r.PatchJSON, "{}"),
		SessionID:                 uuidString(r.SessionID),
		ProposalID:                uuidString(r.ProposalID),
		DocumentTemplateVersionID: uuidString(r.DocumentTemplateVersionID),
		SourceProjectIDs:          rawOrDefault(r.SourceProjectIDs, "[]"),
		DiagramUsages:             rawOrDefault(r.DiagramUsages, "[]"),
		ChangeKind:                r.ChangeKind,
		ApplyMode:                 r.ApplyMode,
		Summary:                   r.Summary,
		CreatedBy:                 r.CreatedBy.String(),
		CreatedAt:                 formatTime(r.CreatedAt),
	}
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

func toCollaboratorResponse(c *models.DocumentCollaborator) DocumentCollaboratorResponse {
	if c == nil {
		return DocumentCollaboratorResponse{}
	}
	return DocumentCollaboratorResponse{
		ID:         c.ID.String(),
		DocumentID: c.DocumentID.String(),
		UserID:     c.UserID.String(),
		Role:       c.Role,
		CreatedAt:  formatTime(c.CreatedAt),
		UpdatedAt:  formatTime(c.UpdatedAt),
	}
}

func toTraceSessionResponse(s *models.AgentSession) *DocCreationTraceSessionResponse {
	if s == nil {
		return nil
	}
	return &DocCreationTraceSessionResponse{
		ID:             s.ID.String(),
		Status:         string(s.Status),
		Strategy:       s.Strategy,
		SkillID:        uuidString(s.SkillID),
		OutputLanguage: s.OutputLanguage,
		StepCount:      s.StepCount,
		Result:         s.Result,
		ErrorMessage:   s.ErrorMsg,
		CreatedAt:      formatTime(s.CreatedAt),
		CompletedAt:    timeString(s.CompletedAt),
	}
}

func toTraceStepResponse(s *models.AgentStep) DocCreationTraceStepResponse {
	if s == nil {
		return DocCreationTraceStepResponse{}
	}
	return DocCreationTraceStepResponse{
		StepNumber:       s.StepNumber,
		StepType:         s.StepType,
		ToolName:         s.ToolName,
		ToolInput:        s.ToolInput,
		ToolOutput:       s.ToolOutput,
		Reasoning:        s.Reasoning,
		DurationMs:       s.DurationMs,
		Status:           s.Status,
		PromptTokens:     s.PromptTokens,
		CompletionTokens: s.CompletionTokens,
		CreatedAt:        formatTime(s.CreatedAt),
	}
}

func toDocumentTemplateResponse(t *models.DocumentTemplate) DocumentTemplateResponse {
	if t == nil {
		return DocumentTemplateResponse{}
	}
	return DocumentTemplateResponse{
		ID:               t.ID.String(),
		Slug:             t.Slug,
		Name:             t.Name,
		Description:      t.Description,
		Category:         t.Category,
		Visibility:       t.Visibility,
		OwnerID:          uuidString(t.OwnerID),
		DefaultVersionID: uuidString(t.DefaultVersionID),
		Status:           t.Status,
		CreatedAt:        formatTime(t.CreatedAt),
		UpdatedAt:        formatTime(t.UpdatedAt),
	}
}

func toTemplateVersionResponse(t templateVersionRecord) TemplateVersionResponse {
	return TemplateVersionResponse{
		ID:              t.ID.String(),
		TemplateID:      t.TemplateID.String(),
		TemplateSlug:    t.TemplateSlug,
		TemplateName:    t.TemplateName,
		VersionNo:       t.VersionNo,
		BodyMarkdown:    t.BodyMarkdown,
		VariablesSchema: rawOrDefault(t.VariablesSchema, "{}"),
		DiagramSlots:    rawOrDefault(t.DiagramSlots, "[]"),
		SampleContext:   rawOrDefault(t.SampleContext, "{}"),
		Status:          t.Status,
		CreatedAt:       formatTime(t.CreatedAt),
		UpdatedAt:       formatTime(t.UpdatedAt),
	}
}

func rawOrDefault(value, fallback string) json.RawMessage {
	if value == "" {
		value = fallback
	}
	return json.RawMessage(value)
}

func uuidString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func formatTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format("2006-01-02T15:04:05Z")
}

func timeString(t *time.Time) *string {
	if t == nil || t.IsZero() {
		return nil
	}
	value := formatTime(*t)
	return &value
}
