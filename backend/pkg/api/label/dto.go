package label

import (
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ErrorResponse is the standard error envelope.
type ErrorResponse struct {
	Error string `json:"error"`
}

// LabelResponse is one label with its member count.
type LabelResponse struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Color     string `json:"color,omitempty"`
	Count     int64  `json:"count"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

// ListLabelsResponse wraps the owner's labels.
type ListLabelsResponse struct {
	Labels []LabelResponse `json:"labels"`
	Total  int             `json:"total"`
}

// CreateLabelRequest is the body for POST /studio/labels.
type CreateLabelRequest struct {
	Name  string `json:"name"`
	Color string `json:"color"`
}

// UpdateLabelRequest is the body for PATCH /studio/labels/:id. Nil = unchanged.
type UpdateLabelRequest struct {
	Name  *string `json:"name"`
	Color *string `json:"color"`
}

// MembershipRequest is the body for attach / detach.
type MembershipRequest struct {
	AssetType string `json:"asset_type"`
	AssetID   string `json:"asset_id"`
}

func toLabelResponse(l LabelWithCount) LabelResponse {
	return LabelResponse{
		ID:        l.ID.String(),
		Name:      l.Name,
		Color:     l.Color,
		Count:     l.Count,
		CreatedAt: l.CreatedAt.UTC().Format(time.RFC3339),
		UpdatedAt: l.UpdatedAt.UTC().Format(time.RFC3339),
	}
}

func toLabelResponseFromModel(l *models.StudioLabel) LabelResponse {
	return LabelResponse{
		ID:        l.ID.String(),
		Name:      l.Name,
		Color:     l.Color,
		CreatedAt: l.CreatedAt.UTC().Format(time.RFC3339),
		UpdatedAt: l.UpdatedAt.UTC().Format(time.RFC3339),
	}
}
