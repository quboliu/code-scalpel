package doccreation

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// RestoreDraftToRevision restores a draft document content to a historical revision.
func (s *Service) RestoreDraftToRevision(userID, documentID, revisionID uuid.UUID) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var restoredRevision *models.DocumentRevision

	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		revision, targetDoc, err := s.findOwnedRevisionWithRepo(tx, userID, revisionID)
		if err != nil {
			return err
		}
		if targetDoc.ID != documentID {
			return ErrRevisionNotFound
		}

		doc = targetDoc
		revisionBody := documentRevisionBodyWithContent(revision.MarkdownSnapshot, revision.ContentSnapshot)
		revisionDraft := currentRevisionDraftFromBody(revisionBody, models.DocumentRevision{
			DocumentID:                doc.ID,
			ProposalID:                nil,
			DocumentTemplateVersionID: revision.DocumentTemplateVersionID,
			SourceProjectIDs:          revision.SourceProjectIDs,
			DiagramUsages:             revision.DiagramUsages,
			ChangeKind:                models.DocumentRevisionChangeRestore,
			Summary:                   "恢复到历史版本",
			CreatedBy:                 userID,
		}, nil)
		restoredRevision, err = s.createCurrentRevisionWithRepo(tx, doc, revisionDraft)
		if err != nil {
			return err
		}

		reloaded, err := tx.FindDocumentByID(context.Background(), doc.ID)
		if err != nil {
			return err
		}
		*doc = *reloaded
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	if restoredRevision == nil {
		return nil, nil, ErrRevisionNotFound
	}
	s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)
	return doc, restoredRevision, nil
}

// ForkDraftFromRevision creates a new draft document from a historical revision.
func (s *Service) ForkDraftFromRevision(userID, documentID, revisionID uuid.UUID, title string) (*models.Document, *models.DocumentRevision, error) {
	var doc models.Document
	var revision *models.DocumentRevision

	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		sourceRevision, sourceDoc, err := s.findOwnedRevisionWithRepo(tx, userID, revisionID)
		if err != nil {
			return err
		}
		if sourceDoc.ID != documentID {
			return ErrRevisionNotFound
		}

		collection, err := s.ensureCreationDraftsCollectionWithRepo(tx, userID)
		if err != nil {
			return err
		}

		cleanTitle := strings.TrimSpace(title)
		if cleanTitle == "" {
			cleanTitle = sourceDoc.Title
		}
		doc = models.Document{
			CollectionID:        collection.ID,
			OwnerID:             userID,
			Visibility:          models.DocumentVisibilityPrivate,
			Title:               truncateString(cleanTitle, 512),
			Tags:                sourceDoc.Tags,
			Content:             sourceRevision.ContentSnapshot,
			Markdown:            sourceRevision.MarkdownSnapshot,
			Attachments:         "{}",
			ForkedFromID:        &sourceDoc.ID,
			ForkedFromVersionID: &sourceRevision.ID,
			WordCount:           computeWordCount(sourceRevision.MarkdownSnapshot),
			CreatedBy:           userID,
		}
		if err := tx.CreateDocument(context.Background(), &doc); err != nil {
			return err
		}

		revisionBody := documentRevisionBodyWithContent(sourceRevision.MarkdownSnapshot, sourceRevision.ContentSnapshot)
		revisionDraft := currentRevisionDraftFromBody(revisionBody, models.DocumentRevision{
			DocumentID:                doc.ID,
			ProposalID:                nil,
			DocumentTemplateVersionID: sourceRevision.DocumentTemplateVersionID,
			SourceProjectIDs:          sourceRevision.SourceProjectIDs,
			DiagramUsages:             sourceRevision.DiagramUsages,
			ChangeKind:                models.DocumentRevisionChangeInitial,
			Summary:                   "从历史版本创建草稿",
			CreatedBy:                 userID,
		}, nil)
		initialRevision, err := s.createCurrentRevisionWithRepo(tx, &doc, revisionDraft)
		if err != nil {
			return err
		}
		revision = initialRevision
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)
	return &doc, revision, nil
}
