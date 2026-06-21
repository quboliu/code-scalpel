// Package project provides project management handlers and services.
package project

import "github.com/quboliu/code-scalpel/backend/internal/models"

// CreateProjectRequest represents a request to create a new project.
type CreateProjectRequest struct {
	Name        string `json:"name" binding:"required,min=1,max=255"`
	Description string `json:"description" binding:"max=2000"`
	Visibility  string `json:"visibility" binding:"required,oneof=public private"`
	SourceType  string `json:"source_type" binding:"required,oneof=git_url zip_upload"`
	SourceURL   string `json:"source_url" binding:"omitempty,url"`
	Language    string `json:"language" binding:"omitempty,oneof=go java python c cpp rust typescript"`
}

// UpdateProjectRequest represents a request to update a project.
type UpdateProjectRequest struct {
	Name        *string `json:"name" binding:"omitempty,min=1,max=255"`
	Description *string `json:"description" binding:"omitempty,max=2000"`
	Visibility  *string `json:"visibility" binding:"omitempty,oneof=public private"`
}

// ProjectResponse represents a project in API responses.
type ProjectResponse struct {
	ID          string `json:"id"`
	OwnerID     string `json:"owner_id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Visibility  string `json:"visibility"`
	SourceType  string `json:"source_type"`
	SourceURL   string `json:"source_url,omitempty"`
	Language    string `json:"language,omitempty"`
	CreatedAt   string `json:"created_at"`
	UpdatedAt   string `json:"updated_at"`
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
	return ProjectResponse{
		ID:          p.ID.String(),
		OwnerID:     p.OwnerID.String(),
		Name:        p.Name,
		Description: p.Description,
		Visibility:  string(p.Visibility),
		SourceType:  string(p.SourceType),
		SourceURL:   p.SourceURL,
		Language:    p.Language,
		CreatedAt:   p.CreatedAt.Format("2006-01-02T15:04:05Z"),
		UpdatedAt:   p.UpdatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
