package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type appliedProposalRevisionWriteInput struct {
	userID       uuid.UUID
	proposal     *models.DocumentChangeProposal
	doc          *models.Document
	nextMarkdown string
	applyMode    string
	changeKind   string
}

func (s *Service) writeAppliedProposalRevisionWithDB(
	tx *gorm.DB,
	input appliedProposalRevisionWriteInput,
) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	sourceProjectIDs, err := s.sourceProjectIDsForProposalWithDB(tx, input.userID, input.proposal)
	if err != nil {
		return nil, nil, nil, err
	}
	templateVersionID, err := s.templateVersionIDForProposalWithDB(tx, input.userID, input.proposal)
	if err != nil {
		return nil, nil, nil, err
	}
	diagramUsages, err := s.diagramUsagesForProposalWithDB(tx, input.userID, input.proposal)
	if err != nil {
		return nil, nil, nil, err
	}

	nextContent := input.doc.Content
	var parentRevisionID *uuid.UUID
	if input.doc.CurrentRevisionID != nil {
		parent := *input.doc.CurrentRevisionID
		parentRevisionID = &parent
	}
	revision := models.DocumentRevision{
		DocumentID:                input.doc.ID,
		ParentRevisionID:          parentRevisionID,
		MarkdownSnapshot:          input.nextMarkdown,
		ContentSnapshot:           nextContent,
		PatchJSON:                 input.proposal.PatchJSON,
		SessionID:                 input.proposal.SessionID,
		ProposalID:                &input.proposal.ID,
		DocumentTemplateVersionID: templateVersionID,
		SourceProjectIDs:          mustMarshalStrings(sourceProjectIDs),
		DiagramUsages:             diagramUsages,
		ChangeKind:                input.changeKind,
		ApplyMode:                 input.applyMode,
		Summary:                   input.proposal.Summary,
		CreatedBy:                 input.userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return nil, nil, nil, err
	}
	if err := tx.Model(input.doc).Updates(map[string]any{
		"markdown":            input.nextMarkdown,
		"content":             nextContent,
		"word_count":          computeWordCount(input.nextMarkdown),
		"current_revision_id": revision.ID,
	}).Error; err != nil {
		return nil, nil, nil, err
	}
	if err := tx.Model(input.proposal).Updates(map[string]any{
		"status":              models.DocumentProposalStatusApplied,
		"applied_revision_id": revision.ID,
	}).Error; err != nil {
		return nil, nil, nil, err
	}

	input.proposal.Status = models.DocumentProposalStatusApplied
	input.proposal.AppliedRevisionID = &revision.ID
	if err := tx.First(input.doc, "id = ?", input.doc.ID).Error; err != nil {
		return nil, nil, nil, err
	}
	return input.proposal, &revision, input.doc, nil
}
