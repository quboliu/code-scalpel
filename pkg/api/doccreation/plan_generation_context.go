package doccreation

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type planGenerationContext struct {
	sourceProjectIDs   []string
	diagramRefs        []diagramReference
	paradigmReferences paradigmreference.Result
}

func (s *Service) preparePlanGenerationContextWithRepo(repo Repository, userID uuid.UUID, plan *models.DocCreationPlan, preResolved *paradigmreference.Result) (planGenerationContext, error) {
	sourceProjectIDs, err := s.validateSourceProjectIDsWithRepo(repo, userID, storedStringArray(plan.SourceProjectIDs))
	if err != nil {
		return planGenerationContext{}, err
	}
	plan.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)

	diagramRefs, err := s.findDiagramReferencesWithRepo(repo, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
	if err != nil {
		return planGenerationContext{}, err
	}
	var resolvedParadigmReferences paradigmreference.Result
	if preResolved != nil {
		resolvedParadigmReferences = *preResolved
	} else {
		storedParadigmReferences, _, err := paradigmReferencesFromPlanJSON(plan.PlanJSON)
		if err != nil {
			return planGenerationContext{}, ErrInvalidRequest
		}
		resolvedParadigmReferences, err = s.resolveParadigmReferences(context.Background(), userID, storedParadigmReferences)
		if err != nil {
			return planGenerationContext{}, err
		}
	}

	return planGenerationContext{
		sourceProjectIDs:   sourceProjectIDs,
		diagramRefs:        diagramRefs,
		paradigmReferences: resolvedParadigmReferences,
	}, nil
}
