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
		applied, err := s.applyPendingProposalWithTx(
			tx,
			userID,
			proposalID,
			confirmedProposalRevisionMode(),
		)
		if err != nil {
			return err
		}
		proposal, revision, doc = applied.apiValues()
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

type pendingProposalApplication struct {
	proposal     *models.DocumentChangeProposal
	doc          *models.Document
	nextMarkdown string
}

func newPendingProposalApplication(
	proposal *models.DocumentChangeProposal,
	doc *models.Document,
) (pendingProposalApplication, error) {
	if err := ensurePendingProposal(proposal); err != nil {
		return pendingProposalApplication{}, err
	}
	if doc == nil {
		return pendingProposalApplication{}, ErrDocumentNotFound
	}
	if !sameUUIDPointer(proposal.BaseRevisionID, doc.CurrentRevisionID) {
		return pendingProposalApplication{}, ErrProposalConflict
	}

	nextMarkdown, err := applyProposalMarkdownPatch(doc.Markdown, proposal.PatchJSON, proposal.PreviewMarkdown)
	if err != nil {
		return pendingProposalApplication{}, err
	}
	if strings.TrimSpace(nextMarkdown) == "" {
		return pendingProposalApplication{}, ErrInvalidRequest
	}
	return pendingProposalApplication{
		proposal:     proposal,
		doc:          doc,
		nextMarkdown: nextMarkdown,
	}, nil
}

func (a pendingProposalApplication) revisionBody() documentRevisionBody {
	return documentRevisionBodyWithContent(a.nextMarkdown, a.doc.Content)
}

func (a pendingProposalApplication) revisionSeed(createdBy uuid.UUID) models.DocumentRevision {
	return models.DocumentRevision{
		DocumentID: a.doc.ID,
		PatchJSON:  a.proposal.PatchJSON,
		SessionID:  a.proposal.SessionID,
		ProposalID: &a.proposal.ID,
		Summary:    a.proposal.Summary,
		CreatedBy:  createdBy,
	}
}

func (a pendingProposalApplication) revisionDraft(createdBy uuid.UUID) appliedProposalRevisionDraft {
	return appliedProposalRevisionDraft{
		body: a.revisionBody(),
		seed: a.revisionSeed(createdBy),
	}
}

type appliedProposalRevisionDraft struct {
	body documentRevisionBody
	seed models.DocumentRevision
}

func (d appliedProposalRevisionDraft) revisionInput(
	context proposalRevisionContext,
	mode appliedProposalRevisionMode,
) models.DocumentRevision {
	return context.withRevisionMetadata(mode.withRevisionMode(d.body.withSnapshots(d.seed)))
}

func (d appliedProposalRevisionDraft) documentUpdates() map[string]any {
	return d.body.documentUpdates(nil)
}

type appliedProposalResult struct {
	proposal *models.DocumentChangeProposal
	revision *models.DocumentRevision
	doc      *models.Document
}

func (r appliedProposalResult) apiValues() (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document) {
	return r.proposal, r.revision, r.doc
}

func (r appliedProposalResult) withGeneratedExecutionResult(result generatedProposalExecutionResult) generatedProposalExecutionResult {
	if r.proposal != nil {
		result.proposal = *r.proposal
	}
	result.doc = r.doc
	result.currentRevision = r.revision
	return result
}

type appliedProposalRevisionMode struct {
	applyMode  string
	changeKind string
}

func confirmedProposalRevisionMode() appliedProposalRevisionMode {
	return appliedProposalRevisionMode{
		applyMode:  models.DocumentApplyModeConfirm,
		changeKind: models.DocumentRevisionChangeAgentSuggestion,
	}
}

func autoAppliedProposalRevisionMode() appliedProposalRevisionMode {
	return appliedProposalRevisionMode{
		applyMode:  models.DocumentApplyModeAuto,
		changeKind: models.DocumentRevisionChangeAgentAutoApply,
	}
}

func (m appliedProposalRevisionMode) withRevisionMode(revision models.DocumentRevision) models.DocumentRevision {
	revision.ApplyMode = m.applyMode
	revision.ChangeKind = m.changeKind
	return revision
}

func (s *Service) applyPendingProposalWithTx(
	tx *gorm.DB,
	userID, proposalID uuid.UUID,
	revisionMode appliedProposalRevisionMode,
) (appliedProposalResult, error) {
	application, err := s.preparePendingProposalApplicationWithDB(tx, userID, proposalID)
	if err != nil {
		return appliedProposalResult{}, err
	}
	return s.writeAppliedProposalRevisionWithDB(tx, appliedProposalRevisionWriteInput{
		userID:       userID,
		application:  application,
		revisionMode: revisionMode,
	})
}

func (s *Service) preparePendingProposalApplicationWithDB(
	tx *gorm.DB,
	userID, proposalID uuid.UUID,
) (pendingProposalApplication, error) {
	foundProposal, err := s.findOwnedProposalWithDB(tx, userID, proposalID)
	if err != nil {
		return pendingProposalApplication{}, err
	}
	if err := ensurePendingProposal(foundProposal); err != nil {
		return pendingProposalApplication{}, err
	}

	doc, err := s.findOwnedDocumentWithDB(tx, userID, foundProposal.DocumentID)
	if err != nil {
		return pendingProposalApplication{}, err
	}
	return newPendingProposalApplication(foundProposal, doc)
}

// RejectProposal marks a pending proposal as rejected.
func (s *Service) RejectProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, err
	}
	if err := ensurePendingProposal(proposal); err != nil {
		return nil, err
	}
	return proposal, markProposalRejectedWithDB(s.db, proposal)
}
