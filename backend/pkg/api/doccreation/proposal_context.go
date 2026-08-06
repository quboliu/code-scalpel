package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type proposalRevisionContext struct {
	sourceProjectIDs []string
	diagramUsages    string
}

func (c proposalRevisionContext) withRevisionMetadata(revision models.DocumentRevision) models.DocumentRevision {
	revision.SourceProjectIDs = mustMarshalStrings(c.sourceProjectIDs)
	if c.diagramUsages == "" {
		revision.DiagramUsages = "[]"
	} else {
		revision.DiagramUsages = c.diagramUsages
	}
	return revision
}

func (s *Service) proposalRevisionContextForProposalWithRepo(repo Repository, userID uuid.UUID, proposal *models.DocumentChangeProposal) (proposalRevisionContext, error) {
	context := proposalRevisionContext{
		sourceProjectIDs: []string{},
		diagramUsages:    "[]",
	}
	if proposal == nil {
		return context, nil
	}

	sourceProjectIDs := sourceProjectIDsFromPatch(proposal.PatchJSON)
	diagramSetIDs := diagramSetIDsFromPatch(proposal.PatchJSON)

	var (
		plan *models.DocCreationPlan
		err  error
	)
	if proposal.PlanID != nil && (len(sourceProjectIDs) == 0 || len(diagramSetIDs) == 0) {
		plan, err = s.proposalContextPlanWithRepo(repo, userID, *proposal.PlanID)
		if err != nil {
			return context, err
		}
	}
	if plan != nil {
		if len(sourceProjectIDs) == 0 {
			sourceProjectIDs = storedStringArray(plan.SourceProjectIDs)
		}
		if len(diagramSetIDs) == 0 {
			diagramSetIDs = diagramSetIDsFromPlanJSON(plan.PlanJSON)
		}
	}

	if len(sourceProjectIDs) > 0 {
		context.sourceProjectIDs, err = s.validateSourceProjectIDsWithRepo(repo, userID, sourceProjectIDs)
		if err != nil {
			return context, err
		}
	}
	if len(diagramSetIDs) > 0 {
		diagramRefs, err := s.findDiagramReferencesWithRepo(repo, userID, diagramSetIDs)
		if err != nil {
			return context, err
		}
		context.diagramUsages = mustMarshalValue(diagramUsagesForDiagramReferences(diagramRefs), "[]")
	}
	return context, nil
}

func (s *Service) proposalContextPlanWithRepo(repo Repository, userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	plan, err := repo.FindOwnedPlan(context.Background(), planID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return plan, nil
}
