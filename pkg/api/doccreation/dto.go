package doccreation

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type templateVersionRecord struct {
	ID              uuid.UUID
	TemplateID      uuid.UUID
	TemplateSlug    string
	TemplateName    string
	VersionNo       int
	BodyMarkdown    string
	SchemaVersion   int
	ParadigmJSON    string
	VariablesSchema string
	DiagramSlots    string
	SampleContext   string
	Status          string
	CreatedAt       time.Time
	UpdatedAt       time.Time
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

func toCommentResponse(c *models.DocumentComment) DocumentCommentResponse {
	if c == nil {
		return DocumentCommentResponse{}
	}
	return DocumentCommentResponse{
		ID:              c.ID.String(),
		ThreadID:        c.ThreadID.String(),
		DocumentID:      c.DocumentID.String(),
		ParentCommentID: uuidString(c.ParentCommentID),
		Body:            c.Body,
		CreatedBy:       c.CreatedBy.String(),
		CreatedAt:       formatTime(c.CreatedAt),
		UpdatedAt:       formatTime(c.UpdatedAt),
	}
}

func toCommentThreadResponse(t *models.DocumentCommentThread, comments []models.DocumentComment) DocumentCommentThreadResponse {
	if t == nil {
		return DocumentCommentThreadResponse{}
	}
	commentResponses := make([]DocumentCommentResponse, len(comments))
	for i := range comments {
		commentResponses[i] = toCommentResponse(&comments[i])
	}
	return DocumentCommentThreadResponse{
		ID:         t.ID.String(),
		DocumentID: t.DocumentID.String(),
		RevisionID: uuidString(t.RevisionID),
		AnchorType: t.AnchorType,
		AnchorJSON: rawOrDefault(t.AnchorJSON, "{}"),
		Status:     t.Status,
		CreatedBy:  t.CreatedBy.String(),
		ResolvedBy: uuidString(t.ResolvedBy),
		ResolvedAt: timeString(t.ResolvedAt),
		CreatedAt:  formatTime(t.CreatedAt),
		UpdatedAt:  formatTime(t.UpdatedAt),
		Comments:   commentResponses,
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
