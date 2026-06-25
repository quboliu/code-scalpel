package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type appliedProposalRevisionWriteInput struct {
	userID      uuid.UUID
	application pendingProposalApplication
	applyMode   string
	changeKind  string
}

func (s *Service) writeAppliedProposalRevisionWithDB(
	tx *gorm.DB,
	input appliedProposalRevisionWriteInput,
) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	proposal := input.application.proposal
	doc := input.application.doc
	nextMarkdown := input.application.nextMarkdown

	revisionContext, err := s.proposalRevisionContextForProposalWithDB(tx, input.userID, proposal)
	if err != nil {
		return nil, nil, nil, err
	}

	nextContent := doc.Content
	revision, err := s.createCurrentRevisionWithDB(tx, doc, models.DocumentRevision{
		DocumentID:                doc.ID,
		MarkdownSnapshot:          nextMarkdown,
		ContentSnapshot:           nextContent,
		PatchJSON:                 proposal.PatchJSON,
		SessionID:                 proposal.SessionID,
		ProposalID:                &proposal.ID,
		DocumentTemplateVersionID: revisionContext.documentTemplateVersionID,
		SourceProjectIDs:          mustMarshalStrings(revisionContext.sourceProjectIDs),
		DiagramUsages:             revisionContext.diagramUsages,
		ChangeKind:                input.changeKind,
		ApplyMode:                 input.applyMode,
		Summary:                   proposal.Summary,
		CreatedBy:                 input.userID,
	}, map[string]any{
		"markdown":   nextMarkdown,
		"content":    nextContent,
		"word_count": computeWordCount(nextMarkdown),
	})
	if err != nil {
		return nil, nil, nil, err
	}
	if err := markProposalAppliedWithDB(tx, proposal, revision.ID); err != nil {
		return nil, nil, nil, err
	}

	if err := tx.First(doc, "id = ?", doc.ID).Error; err != nil {
		return nil, nil, nil, err
	}
	return proposal, revision, doc, nil
}
