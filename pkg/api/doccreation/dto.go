package doccreation

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	doccollectionapi "github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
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
