// Package project provides project management handlers and services.
package project

import (
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateProjectRequest represents a request to create a new project.
type CreateProjectRequest struct {
	Name        string `json:"name" binding:"required,min=1,max=255"`
	Description string `json:"description" binding:"max=2000"`
	Visibility  string `json:"visibility" binding:"required,oneof=public private"`
	SourceType  string `json:"source_type" binding:"required,oneof=git_url zip_upload"`
	SourceURL   string `json:"source_url" binding:"omitempty,url"`
	Language    string `json:"language" binding:"omitempty,oneof=go java python c cpp rust typescript polyglot"`
}

// UpdateProjectRequest represents a request to update a project.
type UpdateProjectRequest struct {
	Name        *string `json:"name" binding:"omitempty,min=1,max=255"`
	Description *string `json:"description" binding:"omitempty,max=2000"`
	Visibility  *string `json:"visibility" binding:"omitempty,oneof=public private"`
}

// ProjectResponse represents a project in API responses.
type ProjectResponse struct {
	ID             string                      `json:"id"`
	OwnerID        string                      `json:"owner_id"`
	Name           string                      `json:"name"`
	Description    string                      `json:"description"`
	Visibility     string                      `json:"visibility"`
	SourceType     string                      `json:"source_type"`
	SourceURL      string                      `json:"source_url,omitempty"`
	Language       string                      `json:"language,omitempty"`
	CreatedAt      string                      `json:"created_at"`
	UpdatedAt      string                      `json:"updated_at"`
	AnalysisStatus string                      `json:"analysis_status"`
	AnalyzedAt     string                      `json:"analyzed_at,omitempty"`
	Stats          ProjectStatsResponse        `json:"stats"`
	FileCount      int                         `json:"file_count"`
	Languages      map[string]int              `json:"languages"`
	Frameworks     []ProjectFrameworkResponse  `json:"frameworks"`
	HasTests       bool                        `json:"has_tests"`
	TestFileCount  int                         `json:"test_file_count"`
	Host           string                      `json:"host,omitempty"`
	Architecture   ProjectArchitectureResponse `json:"architecture"`
}

type ProjectStatsResponse struct {
	EntitiesTotal int `json:"entities_total"`
	Functions     int `json:"functions"`
	Methods       int `json:"methods"`
	Classes       int `json:"classes"`
	Structs       int `json:"structs"`
	Interfaces    int `json:"interfaces"`
	Enums         int `json:"enums"`
	TypeAliases   int `json:"type_aliases"`
	Fields        int `json:"fields"`
	Files         int `json:"files"`
	Packages      int `json:"packages"`
	Calls         int `json:"calls"`
	Loc           int `json:"loc"`
}

type ProjectFrameworkResponse struct {
	Name        string `json:"name"`
	EntityCount int    `json:"entity_count"`
}

type ProjectArchitectureResponse struct {
	HasCyclicPackages bool `json:"has_cyclic_packages"`
	CyclicCount       int  `json:"cyclic_count"`
	EntryPointCount   int  `json:"entry_point_count"`
	CrossPackageCalls int  `json:"cross_package_calls"`
}

type ProjectListMetadata struct {
	AnalysisStatus string
	AnalyzedAt     *time.Time
	Stats          ProjectStatsResponse
	FileCount      int
	Languages      map[string]int
	Frameworks     []ProjectFrameworkResponse
	HasTests       bool
	TestFileCount  int
	Host           string
	Architecture   ProjectArchitectureResponse
}

type ProjectListItem struct {
	Project  models.Project
	Metadata ProjectListMetadata
}

// ProjectListResponse represents a paginated list of projects.
type ProjectListResponse struct {
	Projects []ProjectResponse `json:"projects"`
	Total    int64             `json:"total"`
	Page     int               `json:"page"`
	PageSize int               `json:"page_size"`
}

// ToResponse converts a Project model to a ProjectResponse.
func ToResponse(p *models.Project) ProjectResponse {
	return ToResponseWithMetadata(p, ProjectListMetadata{})
}

func ToResponseWithMetadata(p *models.Project, meta ProjectListMetadata) ProjectResponse {
	if meta.AnalysisStatus == "" {
		meta.AnalysisStatus = "none"
	}
	if meta.Languages == nil {
		meta.Languages = map[string]int{}
	}
	if meta.Frameworks == nil {
		meta.Frameworks = []ProjectFrameworkResponse{}
	}
	stats := meta.Stats
	if stats.Files == 0 && meta.FileCount > 0 {
		stats.Files = meta.FileCount
	}
	analyzedAt := ""
	if meta.AnalyzedAt != nil && !meta.AnalyzedAt.IsZero() {
		analyzedAt = meta.AnalyzedAt.UTC().Format("2006-01-02T15:04:05Z")
	}
	return ProjectResponse{
		ID:             p.ID.String(),
		OwnerID:        p.OwnerID.String(),
		Name:           p.Name,
		Description:    p.Description,
		Visibility:     string(p.Visibility),
		SourceType:     string(p.SourceType),
		SourceURL:      p.SourceURL,
		Language:       projectResponseLanguage(p.Language, meta.Languages),
		CreatedAt:      p.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:      p.UpdatedAt.Format("2006-01-02T15:04:05Z"),
		AnalysisStatus: meta.AnalysisStatus,
		AnalyzedAt:     analyzedAt,
		Stats:          stats,
		FileCount:      meta.FileCount,
		Languages:      meta.Languages,
		Frameworks:     meta.Frameworks,
		HasTests:       meta.HasTests,
		TestFileCount:  meta.TestFileCount,
		Host:           meta.Host,
		Architecture:   meta.Architecture,
	}
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
