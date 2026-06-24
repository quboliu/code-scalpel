package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
)

type spaceGeneratedMarkdownPublisher struct {
	inner *spaceapi.Service
}

// NewSpaceGeneratedMarkdownPublisher adapts Space writes for Workbench Doc.
func NewSpaceGeneratedMarkdownPublisher(inner *spaceapi.Service) SpacePublisher {
	if inner == nil {
		return nil
	}
	return spaceGeneratedMarkdownPublisher{inner: inner}
}

func (p spaceGeneratedMarkdownPublisher) PublishGeneratedMarkdown(ctx context.Context, projectID, userID uuid.UUID, req PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	item, revision, err := p.inner.PublishGeneratedMarkdown(ctx, projectID, userID, toSpacePublishGeneratedMarkdownRequest(req))
	if err != nil {
		return nil, nil, mapSpacePublishError(err)
	}
	return item, revision, nil
}

func toSpacePublishGeneratedMarkdownRequest(req PublishGeneratedMarkdownRequest) spaceapi.PublishGeneratedMarkdownRequest {
	return spaceapi.PublishGeneratedMarkdownRequest{
		Path:            req.Path,
		Content:         req.Content,
		Visibility:      req.Visibility,
		ChangeSummary:   req.ChangeSummary,
		Overwrite:       req.Overwrite,
		SourceSessionID: req.SourceSessionID,
		Metadata:        req.Metadata,
	}
}

func mapSpacePublishError(err error) error {
	switch {
	case errors.Is(err, spaceapi.ErrItemAlreadyExists), errors.Is(err, spaceapi.ErrSpaceTargetExists), errors.Is(err, spaceapi.ErrRevisionConflict):
		return ErrSpacePublishConflict
	case errors.Is(err, spaceapi.ErrProjectNotFound), errors.Is(err, spaceapi.ErrNotAuthorized):
		return ErrProjectNotFound
	case errors.Is(err, spaceapi.ErrInvalidPath), errors.Is(err, spaceapi.ErrUnsupportedContent), errors.Is(err, spaceapi.ErrUploadTooLarge):
		return ErrInvalidRequest
	default:
		return err
	}
}
