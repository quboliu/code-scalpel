package doccreation

import (
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type planGenerationContext struct {
	sourceProjectIDs []string
	template         *templateVersionRecord
	diagramRefs      []diagramReference
}

func (s *Service) preparePlanGenerationContextWithDB(tx *gorm.DB, userID uuid.UUID, plan *models.DocCreationPlan) (planGenerationContext, error) {
	sourceProjectIDs, err := s.validateSourceProjectIDsWithDB(tx, userID, storedStringArray(plan.SourceProjectIDs))
	if err != nil {
		return planGenerationContext{}, err
	}
	plan.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)

	var template *templateVersionRecord
	if plan.DocumentTemplateVersionID != nil {
		template, err = s.findTemplateVersionWithDB(tx, userID, *plan.DocumentTemplateVersionID)
		if err != nil {
			return planGenerationContext{}, err
		}
	}

	diagramRefs, err := s.findDiagramReferencesWithDB(tx, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
	if err != nil {
		return planGenerationContext{}, err
	}

	return planGenerationContext{
		sourceProjectIDs: sourceProjectIDs,
		template:         template,
		diagramRefs:      diagramRefs,
	}, nil
}
