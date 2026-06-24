// Package artifact provides generation artifact handlers and DTOs.
package artifact

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ArtifactRunSummary stores compact run metadata needed by artifact views.
//
// task 202605191058: template_* fields renamed to diagram_set_* (templates →
// diagram-sets fusion finalization).
type ArtifactRunSummary struct {
	ID                  string     `json:"id"`
	Status              string     `json:"status"`
	Mode                string     `json:"mode"`
	TargetKind          string     `json:"target_kind"`
	DiagramSetID        string     `json:"diagram_set_id"`
	DiagramSetName      string     `json:"diagram_set_name"`
	DiagramSetSlug      string     `json:"diagram_set_slug,omitempty"`
	DiagramSetVersionID string     `json:"diagram_set_version_id"`
	DiagramSetVersionNo int        `json:"diagram_set_version_no"`
	DiagramSetTitle     string     `json:"diagram_set_title,omitempty"`
	CompletedAt         *time.Time `json:"completed_at,omitempty"`
}

// ArtifactResponse represents a generation artifact.
type ArtifactResponse struct {
	ID               string              `json:"id"`
	GenerationRunID  string              `json:"generation_run_id"`
	ProjectID        string              `json:"project_id"`
	ArtifactType     string              `json:"artifact_type"`
	Engine           string              `json:"engine"`
	Title            string              `json:"title"`
	Summary          string              `json:"summary,omitempty"`
	Status           string              `json:"status"`
	ObjectKey        string              `json:"object_key,omitempty"`
	PreviewText      string              `json:"preview_text,omitempty"`
	RenderedMeta     any                 `json:"rendered_meta"`
	VersionNo        int                 `json:"version_no"`
	ParentArtifactID *string             `json:"parent_artifact_id,omitempty"`
	CreatedBy        string              `json:"created_by"`
	CreatedAt        time.Time           `json:"created_at"`
	UpdatedAt        time.Time           `json:"updated_at"`
	Run              *ArtifactRunSummary `json:"run,omitempty"`
}

// ArtifactListResponse represents a paginated artifact list.
type ArtifactListResponse struct {
	Artifacts []ArtifactResponse `json:"artifacts"`
	Total     int64              `json:"total"`
	Page      int                `json:"page"`
	PageSize  int                `json:"page_size"`
}

type LexiconEvidenceResponse struct {
	Source    string `json:"source"`
	NodeID    string `json:"node_id,omitempty"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	EndLine   int    `json:"end_line,omitempty"`
	Anchor    string `json:"anchor,omitempty"`
}

type LexiconTermResponse struct {
	ID              string                    `json:"id"`
	ProjectID       string                    `json:"project_id"`
	AnalysisVersion string                    `json:"analysis_version"`
	EntryKind       string                    `json:"entry_kind"`
	Scope           string                    `json:"scope"`
	ScopeRef        string                    `json:"scope_ref"`
	Term            string                    `json:"term"`
	Category        string                    `json:"category"`
	Definition      string                    `json:"definition"`
	Usage           string                    `json:"usage"`
	Aliases         []string                  `json:"aliases"`
	Domain          string                    `json:"domain,omitempty"`
	Evidence        []LexiconEvidenceResponse `json:"evidence"`
	CandidateCount  int                       `json:"candidate_count"`
	UpdatedAt       time.Time                 `json:"updated_at"`
}

type LexiconExportFileResponse struct {
	SpaceItemID string `json:"space_item_id"`
	Path        string `json:"path"`
	MimeType    string `json:"mime_type,omitempty"`
	Size        int64  `json:"size,omitempty"`
}

type LexiconExportsResponse struct {
	Markdown        *LexiconExportFileResponse `json:"markdown,omitempty"`
	CSV             *LexiconExportFileResponse `json:"csv,omitempty"`
	SymbolsMarkdown *LexiconExportFileResponse `json:"symbols_markdown,omitempty"`
	SymbolsCSV      *LexiconExportFileResponse `json:"symbols_csv,omitempty"`
}

type LexiconFacetResponse struct {
	Scopes  []string `json:"scopes"`
	Domains []string `json:"domains"`
}

type LexiconListResponse struct {
	Terms    []LexiconTermResponse  `json:"terms"`
	Total    int64                  `json:"total"`
	Page     int                    `json:"page"`
	PageSize int                    `json:"page_size"`
	Facets   LexiconFacetResponse   `json:"facets"`
	Exports  LexiconExportsResponse `json:"exports"`
}

type ArtifactTrackRunResponse struct {
	ID               string          `json:"id"`
	ProjectID        string          `json:"project_id"`
	AnalysisVersion  string          `json:"analysis_version"`
	Track            string          `json:"track"`
	Status           string          `json:"status"`
	Attempt          int             `json:"attempt"`
	ErrorMessage     string          `json:"error_message,omitempty"`
	SpaceItemID      *string         `json:"space_item_id,omitempty"`
	LexiconTermCount int             `json:"lexicon_term_count,omitempty"`
	ArtifactMeta     json.RawMessage `json:"artifact_meta"`
	StartedAt        *time.Time      `json:"started_at,omitempty"`
	FinishedAt       *time.Time      `json:"finished_at,omitempty"`
	UpdatedAt        time.Time       `json:"updated_at"`
}

type ArtifactRunsResponse struct {
	ProjectID       string                     `json:"project_id"`
	AnalysisVersion string                     `json:"analysis_version,omitempty"`
	OverallStatus   string                     `json:"overall_status"`
	Tracks          []ArtifactTrackRunResponse `json:"tracks"`
}

type ArtifactProductStatusItemResponse struct {
	Key             string                    `json:"key"`
	Label           string                    `json:"label"`
	Status          string                    `json:"status"`
	StatusLabel     string                    `json:"status_label"`
	Detail          string                    `json:"detail,omitempty"`
	ErrorMessage    string                    `json:"error_message,omitempty"`
	Track           string                    `json:"track,omitempty"`
	RunStatus       string                    `json:"run_status,omitempty"`
	GraphVersion    string                    `json:"graph_version,omitempty"`
	LayoutVersion   string                    `json:"layout_version,omitempty"`
	AnalysisJobID   string                    `json:"analysis_job_id,omitempty"`
	AnalysisVersion string                    `json:"analysis_version,omitempty"`
	CanRerun        bool                      `json:"can_rerun"`
	UpdatedAt       *time.Time                `json:"updated_at,omitempty"`
	Run             *ArtifactTrackRunResponse `json:"run,omitempty"`
}

type ArtifactProductStatusResponse struct {
	ProjectID string                              `json:"project_id"`
	Items     []ArtifactProductStatusItemResponse `json:"items"`
	UpdatedAt time.Time                           `json:"updated_at"`
}

// ArtifactLineageResponse represents one ordered artifact lineage chain.
type ArtifactLineageResponse struct {
	SelectedArtifactID string             `json:"selected_artifact_id"`
	RootArtifactID     string             `json:"root_artifact_id"`
	Artifacts          []ArtifactResponse `json:"artifacts"`
	Total              int                `json:"total"`
}

func ToArtifactTrackRunResponse(run *models.ArtifactRun) ArtifactTrackRunResponse {
	var spaceItemID *string
	if run.SpaceItemID != nil {
		value := run.SpaceItemID.String()
		spaceItemID = &value
	}
	meta := json.RawMessage(run.ArtifactMeta)
	if len(meta) == 0 || !json.Valid(meta) {
		meta = json.RawMessage("{}")
	}
	return ArtifactTrackRunResponse{
		ID:               run.ID.String(),
		ProjectID:        run.ProjectID.String(),
		AnalysisVersion:  run.AnalysisVersion,
		Track:            string(run.Track),
		Status:           string(run.Status),
		Attempt:          run.Attempt,
		ErrorMessage:     run.ErrorMessage,
		SpaceItemID:      spaceItemID,
		LexiconTermCount: run.LexiconTermCount,
		ArtifactMeta:     meta,
		StartedAt:        run.StartedAt,
		FinishedAt:       run.FinishedAt,
		UpdatedAt:        run.UpdatedAt,
	}
}

// ArtifactContentResponse returns artifact body content.
type ArtifactContentResponse struct {
	ArtifactID    string `json:"artifact_id"`
	Storage       string `json:"storage"`
	InlineContent string `json:"inline_content,omitempty"`
	ObjectKey     string `json:"object_key,omitempty"`
}

// ArtifactReportDataSource summarizes one provenance source used for generation.
type ArtifactReportDataSource struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

// ArtifactReportContextItem summarizes one persisted context item.
type ArtifactReportContextItem struct {
	SourceType string   `json:"source_type"`
	SourceKey  string   `json:"source_key"`
	Title      string   `json:"title,omitempty"`
	Score      *float64 `json:"score,omitempty"`
	OrderNo    int      `json:"order_no"`
}

// ArtifactReportEvidenceFile summarizes one retrieved evidence file.
type ArtifactReportEvidenceFile struct {
	FilePath    string   `json:"file_path"`
	Title       string   `json:"title,omitempty"`
	Reason      string   `json:"reason,omitempty"`
	StartLine   int      `json:"start_line,omitempty"`
	EndLine     int      `json:"end_line,omitempty"`
	Score       *float64 `json:"score,omitempty"`
	SourceKinds []string `json:"source_kinds,omitempty"`
	Excerpt     string   `json:"excerpt,omitempty"`
	IsTruncated bool     `json:"is_truncated,omitempty"`
}

// ArtifactReportEvidenceCoverage summarizes retrieval evidence used by generation.
type ArtifactReportEvidenceCoverage struct {
	Enabled       bool                         `json:"enabled"`
	CandidateHits int                          `json:"candidate_hits"`
	SnippetCount  int                          `json:"snippet_count"`
	Files         []ArtifactReportEvidenceFile `json:"files"`
}

// ArtifactReportWorkflowStep summarizes one execution step in the generation workflow.
type ArtifactReportWorkflowStep struct {
	Key         string         `json:"key"`
	Label       string         `json:"label"`
	Status      string         `json:"status"`
	StartedAt   *time.Time     `json:"started_at,omitempty"`
	CompletedAt *time.Time     `json:"completed_at,omitempty"`
	DurationMS  int64          `json:"duration_ms"`
	Error       string         `json:"error,omitempty"`
	Meta        map[string]any `json:"meta,omitempty"`
}

// ArtifactReportResponse returns a synthesized provenance report for one artifact.
type ArtifactReportResponse struct {
	ArtifactID       string                         `json:"artifact_id"`
	GenerationRunID  string                         `json:"generation_run_id"`
	Filename         string                         `json:"filename"`
	Markdown         string                         `json:"markdown"`
	DataSources      []ArtifactReportDataSource     `json:"data_sources"`
	ContextItems     []ArtifactReportContextItem    `json:"context_items"`
	EvidenceCoverage ArtifactReportEvidenceCoverage `json:"evidence_coverage"`
	WorkflowSteps    []ArtifactReportWorkflowStep   `json:"workflow_steps"`
	GeneratedAt      time.Time                      `json:"generated_at"`
	ParentArtifactID *string                        `json:"parent_artifact_id,omitempty"`
	VersionNo        int                            `json:"version_no"`
}

// CreateArtifactFeedbackRequest represents artifact feedback creation.
type CreateArtifactFeedbackRequest struct {
	FeedbackType string `json:"feedback_type" binding:"required,oneof=useful inaccurate incomplete broken_format needs_revision"`
	Rating       *int   `json:"rating" binding:"omitempty,min=1,max=5"`
	Comment      string `json:"comment"`
}

// ArtifactFeedbackResponse represents artifact feedback.
type ArtifactFeedbackResponse struct {
	ID              string    `json:"id"`
	GenerationRunID string    `json:"generation_run_id"`
	ArtifactID      string    `json:"artifact_id"`
	UserID          string    `json:"user_id"`
	UserDisplayName string    `json:"user_display_name,omitempty"`
	Rating          *int      `json:"rating,omitempty"`
	FeedbackType    string    `json:"feedback_type"`
	Comment         string    `json:"comment,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
}

// ArtifactFeedbackListResponse represents artifact feedback list.
type ArtifactFeedbackListResponse struct {
	Feedback []ArtifactFeedbackResponse `json:"feedback"`
	Total    int64                      `json:"total"`
}

// CreateArtifactRevisionRequest represents artifact revision creation.
type CreateArtifactRevisionRequest struct {
	Comment string `json:"comment"`
}

// ArtifactRevisionRunResponse represents a revision generation run returned by artifact routes.
type ArtifactRevisionRunResponse struct {
	ID                   string                             `json:"id"`
	ProjectID            string                             `json:"project_id"`
	RequestedBy          string                             `json:"requested_by"`
	Mode                 string                             `json:"mode"`
	TargetKind           string                             `json:"target_kind"`
	Status               string                             `json:"status"`
	DiagramSetID         string                             `json:"diagram_set_id"`
	DiagramSetVersionID  string                             `json:"diagram_set_version_id"`
	ReferenceDocumentIDs []string                           `json:"reference_document_ids,omitempty"`
	SourceJobID          *string                            `json:"source_job_id,omitempty"`
	SourceFingerprint    string                             `json:"source_fingerprint"`
	ModelProvider        string                             `json:"model_provider,omitempty"`
	ModelName            string                             `json:"model_name,omitempty"`
	OutputLanguage       string                             `json:"output_language"`
	RequestConfig        json.RawMessage                    `json:"request_config"`
	ContextPlan          json.RawMessage                    `json:"context_plan"`
	ErrorMessage         string                             `json:"error_message,omitempty"`
	StartedAt            *string                            `json:"started_at,omitempty"`
	CompletedAt          *string                            `json:"completed_at,omitempty"`
	CreatedAt            string                             `json:"created_at"`
	UpdatedAt            string                             `json:"updated_at"`
	DiagramSet           *ArtifactRevisionDiagramSetSummary `json:"diagram_set,omitempty"`
	SourceJob            *ArtifactRevisionSourceJobSummary  `json:"source_job,omitempty"`
}

// ArtifactRevisionDiagramSetSummary is a compact diagram set summary embedded in revision responses.
type ArtifactRevisionDiagramSetSummary struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Slug         string `json:"slug,omitempty"`
	Engine       string `json:"engine"`
	VersionID    string `json:"version_id"`
	VersionNo    int    `json:"version_no"`
	VersionTitle string `json:"version_title,omitempty"`
}

// ArtifactRevisionSourceJobSummary is a compact source analysis job summary.
type ArtifactRevisionSourceJobSummary struct {
	ID          string  `json:"id"`
	Status      string  `json:"status"`
	Language    string  `json:"language"`
	CommitHash  string  `json:"commit_hash,omitempty"`
	CompletedAt *string `json:"completed_at,omitempty"`
}

// ErrorResponse represents an artifact error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ToArtifactResponse converts a model artifact to API shape.
func ToArtifactResponse(artifact *models.GenerationArtifact) ArtifactResponse {
	var renderedMeta any = map[string]any{}
	if artifact.RenderedMeta != "" {
		var parsed any
		if err := json.Unmarshal([]byte(artifact.RenderedMeta), &parsed); err == nil {
			renderedMeta = parsed
		}
	}

	var parentArtifactID *string
	if artifact.ParentArtifactID != nil {
		value := artifact.ParentArtifactID.String()
		parentArtifactID = &value
	}

	response := ArtifactResponse{
		ID:               artifact.ID.String(),
		GenerationRunID:  artifact.GenerationRunID.String(),
		ProjectID:        artifact.ProjectID.String(),
		ArtifactType:     artifact.ArtifactType,
		Engine:           artifact.Engine,
		Title:            artifact.Title,
		Summary:          artifact.Summary,
		Status:           artifact.Status,
		ObjectKey:        artifact.ObjectKey,
		PreviewText:      artifact.PreviewText,
		RenderedMeta:     renderedMeta,
		VersionNo:        artifact.VersionNo,
		ParentArtifactID: parentArtifactID,
		CreatedBy:        artifact.CreatedBy.String(),
		CreatedAt:        artifact.CreatedAt,
		UpdatedAt:        artifact.UpdatedAt,
	}

	if artifact.GenerationRun.ID != uuid.Nil {
		slug := ""
		if artifact.GenerationRun.DiagramSet.Slug != nil {
			slug = *artifact.GenerationRun.DiagramSet.Slug
		}
		response.Run = &ArtifactRunSummary{
			ID:                  artifact.GenerationRun.ID.String(),
			Status:              artifact.GenerationRun.Status,
			Mode:                artifact.GenerationRun.Mode,
			TargetKind:          artifact.GenerationRun.TargetKind,
			DiagramSetID:        artifact.GenerationRun.DiagramSetID.String(),
			DiagramSetName:      artifact.GenerationRun.DiagramSet.Name,
			DiagramSetSlug:      slug,
			DiagramSetVersionID: artifact.GenerationRun.DiagramSetVersionID.String(),
			DiagramSetVersionNo: artifact.GenerationRun.DiagramSetVersion.VersionNo,
			DiagramSetTitle:     artifact.GenerationRun.DiagramSetVersion.Title,
			CompletedAt:         artifact.GenerationRun.CompletedAt,
		}
	}

	return response
}

// ToArtifactRevisionRunResponse converts a generation run model into the artifact revision response shape.
func ToArtifactRevisionRunResponse(run *models.GenerationRun) ArtifactRevisionRunResponse {
	var sourceJobID *string
	if run.SourceJobID != nil {
		value := run.SourceJobID.String()
		sourceJobID = &value
	}

	var refDocIDs []string
	if run.ReferenceDocumentIDs != "" && run.ReferenceDocumentIDs != "[]" {
		_ = json.Unmarshal([]byte(run.ReferenceDocumentIDs), &refDocIDs)
	}

	response := ArtifactRevisionRunResponse{
		ID:                   run.ID.String(),
		ProjectID:            run.ProjectID.String(),
		RequestedBy:          run.RequestedBy.String(),
		Mode:                 run.Mode,
		TargetKind:           run.TargetKind,
		Status:               run.Status,
		DiagramSetID:         run.DiagramSetID.String(),
		DiagramSetVersionID:  run.DiagramSetVersionID.String(),
		ReferenceDocumentIDs: refDocIDs,
		SourceJobID:          sourceJobID,
		SourceFingerprint:    run.SourceFingerprint,
		ModelProvider:        run.ModelProvider,
		ModelName:            run.ModelName,
		OutputLanguage:       run.OutputLanguage,
		RequestConfig:        artifactRevisionJSONPayload(run.RequestConfig, "{}"),
		ContextPlan:          artifactRevisionJSONPayload(run.ContextPlan, "{}"),
		ErrorMessage:         run.ErrorMessage,
		CreatedAt:            run.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:            run.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}

	if run.StartedAt != nil {
		value := run.StartedAt.Format("2006-01-02T15:04:05Z")
		response.StartedAt = &value
	}
	if run.CompletedAt != nil {
		value := run.CompletedAt.Format("2006-01-02T15:04:05Z")
		response.CompletedAt = &value
	}
	if run.DiagramSet.ID != uuid.Nil && run.DiagramSetVersion.ID != uuid.Nil {
		slug := ""
		if run.DiagramSet.Slug != nil {
			slug = *run.DiagramSet.Slug
		}
		response.DiagramSet = &ArtifactRevisionDiagramSetSummary{
			ID:           run.DiagramSet.ID.String(),
			Name:         run.DiagramSet.Name,
			Slug:         slug,
			Engine:       run.DiagramSet.Engine,
			VersionID:    run.DiagramSetVersion.ID.String(),
			VersionNo:    run.DiagramSetVersion.VersionNo,
			VersionTitle: run.DiagramSetVersion.Title,
		}
	}
	if run.SourceJob != nil {
		var completedAt *string
		if run.SourceJob.CompletedAt != nil {
			value := run.SourceJob.CompletedAt.Format("2006-01-02T15:04:05Z")
			completedAt = &value
		}
		response.SourceJob = &ArtifactRevisionSourceJobSummary{
			ID:          run.SourceJob.ID.String(),
			Status:      string(run.SourceJob.Status),
			Language:    run.SourceJob.Language,
			CommitHash:  run.SourceJob.CommitHash,
			CompletedAt: completedAt,
		}
	}

	return response
}

func artifactRevisionJSONPayload(raw, fallback string) json.RawMessage {
	if raw == "" {
		return json.RawMessage(fallback)
	}

	var payload json.RawMessage
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return json.RawMessage(fallback)
	}

	return payload
}

// ToArtifactFeedbackResponse converts a feedback model to API shape.
func ToArtifactFeedbackResponse(feedback *models.GenerationFeedback) ArtifactFeedbackResponse {
	response := ArtifactFeedbackResponse{
		ID:              feedback.ID.String(),
		GenerationRunID: feedback.GenerationRunID.String(),
		ArtifactID:      feedback.ArtifactID.String(),
		UserID:          feedback.UserID.String(),
		Rating:          feedback.Rating,
		FeedbackType:    feedback.FeedbackType,
		Comment:         feedback.Comment,
		CreatedAt:       feedback.CreatedAt,
	}
	if feedback.User.ID != uuid.Nil {
		response.UserDisplayName = feedback.User.DisplayName
	}
	return response
}
