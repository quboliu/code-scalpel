package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type UpsertCollaboratorRequest struct {
	UserID string `json:"user_id" binding:"required,uuid"`
	Role   string `json:"role" binding:"omitempty,oneof=viewer commenter editor owner"`
}

type CreateCommentThreadRequest struct {
	RevisionID *string         `json:"revision_id" binding:"omitempty,uuid"`
	AnchorType string          `json:"anchor_type"`
	AnchorJSON json.RawMessage `json:"anchor_json"`
	Body       string          `json:"body" binding:"required"`
}

type ReplyCommentRequest struct {
	Body string `json:"body" binding:"required"`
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

type DocumentCommentResponse struct {
	ID              string  `json:"id"`
	ThreadID        string  `json:"thread_id"`
	DocumentID      string  `json:"document_id"`
	ParentCommentID *string `json:"parent_comment_id,omitempty"`
	Body            string  `json:"body"`
	CreatedBy       string  `json:"created_by"`
	CreatedAt       string  `json:"created_at"`
	UpdatedAt       string  `json:"updated_at"`
}

type DocumentCommentThreadResponse struct {
	ID         string                    `json:"id"`
	DocumentID string                    `json:"document_id"`
	RevisionID *string                   `json:"revision_id,omitempty"`
	AnchorType string                    `json:"anchor_type"`
	AnchorJSON json.RawMessage           `json:"anchor_json"`
	Status     string                    `json:"status"`
	CreatedBy  string                    `json:"created_by"`
	ResolvedBy *string                   `json:"resolved_by,omitempty"`
	ResolvedAt *string                   `json:"resolved_at,omitempty"`
	CreatedAt  string                    `json:"created_at"`
	UpdatedAt  string                    `json:"updated_at"`
	Comments   []DocumentCommentResponse `json:"comments"`
}

type ListCommentThreadsResponse struct {
	Threads []DocumentCommentThreadResponse `json:"threads"`
	Total   int                             `json:"total"`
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
