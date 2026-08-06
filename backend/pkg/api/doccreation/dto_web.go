package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type WebSearchPlanRequest struct {
	Query      string   `json:"query"`
	URLs       []string `json:"urls"`
	MaxResults int      `json:"max_results"`
	Snapshot   *bool    `json:"snapshot"`
}

type DiscoverProjectsRequest struct {
	Limit         int  `json:"limit"`
	IncludePublic bool `json:"include_public"`
}

type DocWebSearchRunResponse struct {
	ID             string          `json:"id"`
	PlanID         string          `json:"plan_id"`
	DLPScanRunID   *string         `json:"dlp_scan_run_id,omitempty"`
	Provider       string          `json:"provider"`
	Query          string          `json:"query"`
	RedactedQuery  string          `json:"redacted_query"`
	Status         string          `json:"status"`
	ResultsCount   int             `json:"results_count"`
	SnapshotsCount int             `json:"snapshots_count"`
	ErrorMessage   string          `json:"error_message,omitempty"`
	MetadataJSON   json.RawMessage `json:"metadata_json"`
	CreatedAt      string          `json:"created_at"`
	UpdatedAt      string          `json:"updated_at"`
}

type DocWebSnapshotResponse struct {
	ID            string          `json:"id"`
	PlanID        string          `json:"plan_id"`
	SearchRunID   *string         `json:"search_run_id,omitempty"`
	URL           string          `json:"url"`
	FinalURL      string          `json:"final_url,omitempty"`
	Title         string          `json:"title,omitempty"`
	Snippet       string          `json:"snippet,omitempty"`
	Status        string          `json:"status"`
	HTTPStatus    int             `json:"http_status"`
	ContentType   string          `json:"content_type,omitempty"`
	ContentSHA256 string          `json:"content_sha256,omitempty"`
	Excerpt       string          `json:"excerpt,omitempty"`
	SnapshotText  string          `json:"snapshot_text,omitempty"`
	ErrorMessage  string          `json:"error_message,omitempty"`
	FetchedAt     *string         `json:"fetched_at,omitempty"`
	MetadataJSON  json.RawMessage `json:"metadata_json"`
	CreatedAt     string          `json:"created_at"`
	UpdatedAt     string          `json:"updated_at"`
}

type WebSearchPlanResponse struct {
	Run       DocWebSearchRunResponse  `json:"run"`
	Snapshots []DocWebSnapshotResponse `json:"snapshots"`
}

type ProjectDiscoveryCandidateResponse struct {
	ProjectID   string   `json:"project_id"`
	Name        string   `json:"name"`
	Description string   `json:"description,omitempty"`
	Language    string   `json:"language,omitempty"`
	Visibility  string   `json:"visibility"`
	Confidence  float64  `json:"confidence"`
	Score       int      `json:"score"`
	Reason      string   `json:"reason"`
	Evidence    []string `json:"evidence"`
}

type DiscoverProjectsResponse struct {
	Plan       DocCreationPlanResponse             `json:"plan"`
	Candidates []ProjectDiscoveryCandidateResponse `json:"candidates"`
}

func toDocWebSearchRunResponse(r *models.DocWebSearchRun) DocWebSearchRunResponse {
	if r == nil {
		return DocWebSearchRunResponse{}
	}
	return DocWebSearchRunResponse{
		ID:             r.ID.String(),
		PlanID:         r.PlanID.String(),
		DLPScanRunID:   uuidString(r.DLPScanRunID),
		Provider:       r.Provider,
		Query:          r.Query,
		RedactedQuery:  r.RedactedQuery,
		Status:         r.Status,
		ResultsCount:   r.ResultsCount,
		SnapshotsCount: r.SnapshotsCount,
		ErrorMessage:   r.ErrorMessage,
		MetadataJSON:   rawOrDefault(r.MetadataJSON, "{}"),
		CreatedAt:      formatTime(r.CreatedAt),
		UpdatedAt:      formatTime(r.UpdatedAt),
	}
}

func toDocWebSnapshotResponse(s *models.DocWebSnapshot) DocWebSnapshotResponse {
	if s == nil {
		return DocWebSnapshotResponse{}
	}
	return DocWebSnapshotResponse{
		ID:            s.ID.String(),
		PlanID:        s.PlanID.String(),
		SearchRunID:   uuidString(s.SearchRunID),
		URL:           s.URL,
		FinalURL:      s.FinalURL,
		Title:         s.Title,
		Snippet:       s.Snippet,
		Status:        s.Status,
		HTTPStatus:    s.HTTPStatus,
		ContentType:   s.ContentType,
		ContentSHA256: s.ContentSHA256,
		Excerpt:       s.Excerpt,
		SnapshotText:  s.SnapshotText,
		ErrorMessage:  s.ErrorMessage,
		FetchedAt:     timeString(s.FetchedAt),
		MetadataJSON:  rawOrDefault(s.MetadataJSON, "{}"),
		CreatedAt:     formatTime(s.CreatedAt),
		UpdatedAt:     formatTime(s.UpdatedAt),
	}
}

func toDocWebSnapshotResponses(snapshots []models.DocWebSnapshot) []DocWebSnapshotResponse {
	responses := make([]DocWebSnapshotResponse, len(snapshots))
	for i := range snapshots {
		responses[i] = toDocWebSnapshotResponse(&snapshots[i])
	}
	return responses
}
