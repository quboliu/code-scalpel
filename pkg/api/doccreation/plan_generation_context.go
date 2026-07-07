package doccreation

import (
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type planGenerationContext struct {
	sourceProjectIDs []string
	diagramRefs      []diagramReference
}

func (s *Service) preparePlanGenerationContextWithRepo(repo Repository, userID uuid.UUID, plan *models.DocCreationPlan) (planGenerationContext, error) {
	sourceProjectIDs, err := s.validateSourceProjectIDsWithRepo(repo, userID, storedStringArray(plan.SourceProjectIDs))
	if err != nil {
		return planGenerationContext{}, err
	}
	plan.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)

	diagramRefs, err := s.findDiagramReferencesWithRepo(repo, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
	if err != nil {
		return planGenerationContext{}, err
	}

	return planGenerationContext{
		sourceProjectIDs: sourceProjectIDs,
		diagramRefs:      diagramRefs,
	}, nil
}
