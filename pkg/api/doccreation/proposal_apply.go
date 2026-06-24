package doccreation

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ApplyProposal accepts a pending proposal and writes the next document revision.
func (s *Service) ApplyProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	var proposal *models.DocumentChangeProposal
	var revision *models.DocumentRevision
	var doc *models.Document

	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundProposal, appliedRevision, appliedDoc, err := s.applyPendingProposalWithTx(
			tx,
			userID,
			proposalID,
			models.DocumentApplyModeConfirm,
			models.DocumentRevisionChangeAgentSuggestion,
		)
		if err != nil {
			return err
		}
		proposal = foundProposal
		revision = appliedRevision
		doc = appliedDoc
		return nil
	})
	if err != nil {
		if errors.Is(err, ErrProposalConflict) {
			if markErr := s.markOwnedProposalConflicted(userID, proposalID); markErr != nil {
				return proposal, nil, doc, markErr
			}
		}
		return proposal, nil, doc, err
	}
	return proposal, revision, doc, nil
}

func (s *Service) markOwnedProposalConflicted(userID, proposalID uuid.UUID) error {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return err
	}
	if proposal.Status == models.DocumentProposalStatusConflicted {
		return nil
	}
	return s.db.Model(proposal).Update("status", models.DocumentProposalStatusConflicted).Error
}

func (s *Service) applyPendingProposalWithTx(
	tx *gorm.DB,
	userID, proposalID uuid.UUID,
	applyMode, changeKind string,
) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	foundProposal, err := s.findOwnedProposalWithDB(tx, userID, proposalID)
	if err != nil {
		return nil, nil, nil, err
	}
	if foundProposal.Status != models.DocumentProposalStatusPending {
		return nil, nil, nil, ErrProposalFinalized
	}

	doc, err := s.findOwnedDocumentWithDB(tx, userID, foundProposal.DocumentID)
	if err != nil {
		return nil, nil, nil, err
	}
	if !sameUUIDPointer(foundProposal.BaseRevisionID, doc.CurrentRevisionID) {
		if uErr := tx.Model(foundProposal).Update("status", models.DocumentProposalStatusConflicted).Error; uErr != nil {
			return nil, nil, nil, uErr
		}
		foundProposal.Status = models.DocumentProposalStatusConflicted
		return nil, nil, nil, ErrProposalConflict
	}

	sourceProjectIDs, err := s.sourceProjectIDsForProposalWithDB(tx, userID, foundProposal)
	if err != nil {
		return nil, nil, nil, err
	}
	templateVersionID, err := s.templateVersionIDForProposalWithDB(tx, userID, foundProposal)
	if err != nil {
		return nil, nil, nil, err
	}
	diagramUsages, err := s.diagramUsagesForProposalWithDB(tx, userID, foundProposal)
	if err != nil {
		return nil, nil, nil, err
	}

	nextMarkdown, err := applyProposalMarkdownPatch(doc.Markdown, foundProposal.PatchJSON, foundProposal.PreviewMarkdown)
	if err != nil {
		if errors.Is(err, ErrProposalConflict) {
			if uErr := tx.Model(foundProposal).Update("status", models.DocumentProposalStatusConflicted).Error; uErr != nil {
				return nil, nil, nil, uErr
			}
			foundProposal.Status = models.DocumentProposalStatusConflicted
		}
		return nil, nil, nil, err
	}
	if strings.TrimSpace(nextMarkdown) == "" {
		return nil, nil, nil, ErrInvalidRequest
	}
	nextContent := doc.Content
	revision := models.DocumentRevision{
		DocumentID:                doc.ID,
		ParentRevisionID:          doc.CurrentRevisionID,
		MarkdownSnapshot:          nextMarkdown,
		ContentSnapshot:           nextContent,
		PatchJSON:                 foundProposal.PatchJSON,
		SessionID:                 foundProposal.SessionID,
		ProposalID:                &foundProposal.ID,
		DocumentTemplateVersionID: templateVersionID,
		SourceProjectIDs:          mustMarshalStrings(sourceProjectIDs),
		DiagramUsages:             diagramUsages,
		ChangeKind:                changeKind,
		ApplyMode:                 applyMode,
		Summary:                   foundProposal.Summary,
		CreatedBy:                 userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return nil, nil, nil, err
	}
	if err := tx.Model(doc).Updates(map[string]any{
		"markdown":            nextMarkdown,
		"content":             nextContent,
		"word_count":          computeWordCount(nextMarkdown),
		"current_revision_id": revision.ID,
	}).Error; err != nil {
		return nil, nil, nil, err
	}
	if err := tx.Model(foundProposal).Updates(map[string]any{
		"status":              models.DocumentProposalStatusApplied,
		"applied_revision_id": revision.ID,
	}).Error; err != nil {
		return nil, nil, nil, err
	}
	foundProposal.Status = models.DocumentProposalStatusApplied
	foundProposal.AppliedRevisionID = &revision.ID
	if err := tx.First(doc, "id = ?", doc.ID).Error; err != nil {
		return nil, nil, nil, err
	}
	return foundProposal, &revision, doc, nil
}

// RejectProposal marks a pending proposal as rejected.
func (s *Service) RejectProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, err
	}
	if proposal.Status != models.DocumentProposalStatusPending {
		return nil, ErrProposalFinalized
	}
	if err := s.db.Model(proposal).Update("status", models.DocumentProposalStatusRejected).Error; err != nil {
		return nil, err
	}
	proposal.Status = models.DocumentProposalStatusRejected
	return proposal, nil
}
