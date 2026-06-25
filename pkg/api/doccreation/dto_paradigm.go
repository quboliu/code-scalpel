package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

type CreateTemplateFromDraftRequest struct {
	RevisionID  *string  `json:"revision_id" binding:"omitempty,uuid"`
	Name        string   `json:"name" binding:"required,min=1,max=255"`
	Slug        string   `json:"slug"`
	Description string   `json:"description"`
	Sanitize    bool     `json:"sanitize"`
	Tags        []string `json:"tags"`
}

type DistillParadigmRequest struct {
	SourceDocumentIDs []string `json:"source_document_ids"`
	TargetTemplateID  *string  `json:"target_template_id" binding:"omitempty,uuid"`
	Goal              string   `json:"goal"`
	Tuning            string   `json:"tuning"`
	Name              string   `json:"name"`
}

type ParadigmTurnRequest struct {
	CurrentMarkdown   string   `json:"current_markdown"`
	Message           string   `json:"message" binding:"required"`
	SourceDocumentIDs []string `json:"source_document_ids"`
	Mode              string   `json:"mode"`
}

type CreateParadigmRequest struct {
	Name          string          `json:"name" binding:"required"`
	Slug          string          `json:"slug"`
	Description   string          `json:"description"`
	BodyMarkdown  string          `json:"body_markdown"`
	SchemaVersion int             `json:"schema_version"`
	Paradigm      json.RawMessage `json:"paradigm"`
}

type CreateParadigmVersionRequest struct {
	BodyMarkdown  string          `json:"body_markdown"`
	SchemaVersion int             `json:"schema_version"`
	Paradigm      json.RawMessage `json:"paradigm"`
	SetDefault    bool            `json:"set_default"`
}

type SetParadigmDefaultVersionRequest struct {
	VersionID string `json:"version_id" binding:"required,uuid"`
}

type DocumentTemplateResponse struct {
	ID                 string  `json:"id"`
	Slug               string  `json:"slug"`
	Name               string  `json:"name"`
	Description        string  `json:"description,omitempty"`
	Category           string  `json:"category,omitempty"`
	Visibility         string  `json:"visibility"`
	OwnerID            *string `json:"owner_id,omitempty"`
	DefaultVersionID   *string `json:"default_version_id,omitempty"`
	PublishedVersionID *string `json:"published_version_id,omitempty"`
	Status             string  `json:"status"`
	CreatedAt          string  `json:"created_at"`
	UpdatedAt          string  `json:"updated_at"`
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
	DLPScanRun      *DLPScanRunResponse      `json:"dlp_scan_run,omitempty"`
	DLPFindings     []DLPFindingResponse     `json:"dlp_findings,omitempty"`
}

type DistillParadigmVersionResponse struct {
	ID              string          `json:"id"`
	TemplateID      string          `json:"template_id"`
	VersionNo       int             `json:"version_no"`
	BodyMarkdown    string          `json:"body_markdown"`
	SchemaVersion   int             `json:"schema_version"`
	ParadigmJSON    json.RawMessage `json:"paradigm_json"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	DiagramSlots    json.RawMessage `json:"diagram_slots"`
	SampleContext   json.RawMessage `json:"sample_context"`
	Status          string          `json:"status"`
	CreatedAt       string          `json:"created_at"`
	UpdatedAt       string          `json:"updated_at"`
}

type DistillParadigmResponse struct {
	TemplateID        string                         `json:"template_id"`
	VersionID         string                         `json:"version_id"`
	VersionNo         int                            `json:"version_no"`
	CreatedTemplate   bool                           `json:"created_template"`
	Template          DocumentTemplateResponse       `json:"template"`
	TemplateVersion   DistillParadigmVersionResponse `json:"template_version"`
	Paradigm          paradigm.ParadigmDoc           `json:"paradigm"`
	CandidateMarkdown string                         `json:"candidate_markdown"`
	Notice            string                         `json:"notice"`
}

type ParadigmTurnSelectedSourceResponse struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Reason string `json:"reason"`
}

type ParadigmTurnResponse struct {
	AssistantText     string                               `json:"assistant_text"`
	CandidateMarkdown string                               `json:"candidate_markdown"`
	CandidateParadigm *paradigm.ParadigmDoc                `json:"candidate_paradigm,omitempty"`
	SelectedSources   []ParadigmTurnSelectedSourceResponse `json:"selected_sources,omitempty"`
}

type ParadigmVersionResponse struct {
	ID            string               `json:"id"`
	TemplateID    string               `json:"template_id"`
	VersionNo     int                  `json:"version_no"`
	BodyMarkdown  string               `json:"body_markdown"`
	SchemaVersion int                  `json:"schema_version"`
	Paradigm      paradigm.ParadigmDoc `json:"paradigm"`
	Status        string               `json:"status"`
	CreatedBy     *string              `json:"created_by,omitempty"`
	CreatedAt     string               `json:"created_at"`
	UpdatedAt     string               `json:"updated_at"`
}

type ParadigmListItemResponse struct {
	ID                  string                   `json:"id"`
	Slug                string                   `json:"slug"`
	Name                string                   `json:"name"`
	Description         string                   `json:"description,omitempty"`
	Category            string                   `json:"category,omitempty"`
	Visibility          string                   `json:"visibility"`
	OwnerID             *string                  `json:"owner_id,omitempty"`
	DefaultVersionID    *string                  `json:"default_version_id,omitempty"`
	PublishedVersionID  *string                  `json:"published_version_id,omitempty"`
	Status              string                   `json:"status"`
	DefaultVersion      *ParadigmVersionResponse `json:"default_version,omitempty"`
	VersionsCount       int64                    `json:"versions_count"`
	BoundDocumentsCount int64                    `json:"bound_documents_count"`
	CreatedAt           string                   `json:"created_at"`
	UpdatedAt           string                   `json:"updated_at"`
}

type ListParadigmsResponse struct {
	Paradigms []ParadigmListItemResponse `json:"paradigms"`
	Total     int64                      `json:"total"`
}

type ParadigmDetailResponse struct {
	Template DocumentTemplateResponse  `json:"template"`
	Versions []ParadigmVersionResponse `json:"versions"`
}

type BoundParadigmDocumentResponse struct {
	ID                     string `json:"id"`
	Title                  string `json:"title"`
	BoundTemplateVersionID string `json:"bound_template_version_id"`
	VersionNo              int    `json:"version_no"`
	IsOutdated             bool   `json:"is_outdated"`
}

type BoundParadigmDocumentsResponse struct {
	Documents []BoundParadigmDocumentResponse `json:"documents"`
	Total     int64                           `json:"total"`
}

func toDocumentTemplateResponse(t *models.DocumentTemplate) DocumentTemplateResponse {
	if t == nil {
		return DocumentTemplateResponse{}
	}
	return DocumentTemplateResponse{
		ID:                 t.ID.String(),
		Slug:               t.Slug,
		Name:               t.Name,
		Description:        t.Description,
		Category:           t.Category,
		Visibility:         t.Visibility,
		OwnerID:            uuidString(&t.OwnerID),
		DefaultVersionID:   uuidString(t.DefaultVersionID),
		PublishedVersionID: uuidString(t.PublishedVersionID),
		Status:             t.Status,
		CreatedAt:          formatTime(t.CreatedAt),
		UpdatedAt:          formatTime(t.UpdatedAt),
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

func toDistillParadigmResponse(result *DistillParadigmResult) DistillParadigmResponse {
	return DistillParadigmResponse{
		TemplateID:      result.Template.ID.String(),
		VersionID:       result.Version.ID.String(),
		VersionNo:       result.Version.VersionNo,
		CreatedTemplate: result.CreatedTemplate,
		Template:        toDocumentTemplateResponse(&result.Template),
		TemplateVersion: DistillParadigmVersionResponse{
			ID:              result.Version.ID.String(),
			TemplateID:      result.Version.TemplateID.String(),
			VersionNo:       result.Version.VersionNo,
			BodyMarkdown:    result.Version.BodyMarkdown,
			SchemaVersion:   result.Version.SchemaVersion,
			ParadigmJSON:    rawOrDefault(result.Version.ParadigmJSON, "{}"),
			VariablesSchema: rawOrDefault(result.Version.VariablesSchema, "{}"),
			DiagramSlots:    rawOrDefault(result.Version.DiagramSlots, "[]"),
			SampleContext:   rawOrDefault(result.Version.SampleContext, "{}"),
			Status:          result.Version.Status,
			CreatedAt:       formatTime(result.Version.CreatedAt),
			UpdatedAt:       formatTime(result.Version.UpdatedAt),
		},
		Paradigm:          result.Paradigm,
		CandidateMarkdown: result.CandidateMarkdown,
		Notice:            result.Notice,
	}
}
