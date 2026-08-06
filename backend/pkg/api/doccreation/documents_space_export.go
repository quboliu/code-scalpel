package doccreation

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) PublishDraftToSpace(ctx context.Context, userID, documentID uuid.UUID, req PublishDraftRequest) (*models.Document, *models.DocumentRevision, *models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if s.spacePublisher == nil {
		return nil, nil, nil, nil, ErrSpacePublishUnavailable
	}
	projectID, err := uuid.Parse(strings.TrimSpace(req.ProjectID))
	if err != nil {
		return nil, nil, nil, nil, ErrInvalidRequest
	}

	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, nil, nil, nil, err
	}

	var revision *models.DocumentRevision
	if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
		revisionID, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
		if err != nil {
			return nil, nil, nil, nil, ErrInvalidRequest
		}
		foundRevision, revisionDoc, err := s.findOwnedRevisionWithRepo(s.repo, userID, revisionID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if revisionDoc.ID != doc.ID {
			return nil, nil, nil, nil, ErrRevisionNotFound
		}
		revision = foundRevision
	} else {
		revision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if revision == nil {
			return nil, nil, nil, nil, ErrRevisionNotFound
		}
	}

	var proposal *models.DocumentChangeProposal
	if req.ProposalID != nil && strings.TrimSpace(*req.ProposalID) != "" {
		proposalID, err := uuid.Parse(strings.TrimSpace(*req.ProposalID))
		if err != nil {
			return nil, nil, nil, nil, ErrInvalidRequest
		}
		proposal, err = s.findOwnedProposal(userID, proposalID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if proposal.DocumentID != doc.ID {
			return nil, nil, nil, nil, ErrProposalNotFound
		}
	} else if revision.ProposalID != nil {
		proposal, _ = s.findOwnedProposal(userID, *revision.ProposalID)
	}

	var sourceSessionID *uuid.UUID
	if proposal != nil && proposal.SessionID != nil {
		sourceSessionID = proposal.SessionID
	} else if revision.SessionID != nil {
		sourceSessionID = revision.SessionID
	}

	targetPath := strings.TrimSpace(req.Path)
	if targetPath == "" {
		targetPath = defaultSpacePathForDocument(doc.Title)
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}

	metadata := map[string]any{
		"source":               "workbench_doc",
		"document_id":          doc.ID.String(),
		"document_revision_id": revision.ID.String(),
		"published_at":         time.Now().UTC().Format(time.RFC3339),
	}
	if proposal != nil {
		metadata["proposal_id"] = proposal.ID.String()
	}
	if sourceSessionID != nil {
		metadata["agent_session_id"] = sourceSessionID.String()
	}

	item, spaceRevision, err := s.spacePublisher.PublishGeneratedMarkdown(ctx, projectID, userID, PublishGeneratedMarkdownRequest{
		Path:            targetPath,
		Content:         revision.MarkdownSnapshot,
		Visibility:      visibility,
		ChangeSummary:   "从 Workbench Doc 发布：" + doc.Title,
		Overwrite:       req.Overwrite,
		SourceSessionID: sourceSessionID,
		Metadata:        metadata,
	})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	return doc, revision, item, spaceRevision, nil
}
