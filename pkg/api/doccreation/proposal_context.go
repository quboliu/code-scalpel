package doccreation

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type proposalRevisionContext struct {
	sourceProjectIDs          []string
	documentTemplateVersionID *uuid.UUID
	diagramUsages             string
}

func (c proposalRevisionContext) withRevisionMetadata(revision models.DocumentRevision) models.DocumentRevision {
	revision.SourceProjectIDs = mustMarshalStrings(c.sourceProjectIDs)
	revision.DocumentTemplateVersionID = c.documentTemplateVersionID
	if c.diagramUsages == "" {
		revision.DiagramUsages = "[]"
	} else {
		revision.DiagramUsages = c.diagramUsages
	}
	return revision
}

func (s *Service) proposalRevisionContextForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) (proposalRevisionContext, error) {
	context := proposalRevisionContext{
		sourceProjectIDs: []string{},
		diagramUsages:    "[]",
	}
	if proposal == nil {
		return context, nil
	}

	sourceProjectIDs := sourceProjectIDsFromPatch(proposal.PatchJSON)
	templateVersionID, err := templateVersionIDFromPatch(proposal.PatchJSON)
	if err != nil {
		return context, err
	}
	diagramSetIDs := diagramSetIDsFromPatch(proposal.PatchJSON)

	var plan *models.DocCreationPlan
	if proposal.PlanID != nil && (len(sourceProjectIDs) == 0 || templateVersionID == nil || len(diagramSetIDs) == 0) {
		plan, err = s.proposalContextPlanWithDB(db, userID, *proposal.PlanID)
		if err != nil {
			return context, err
		}
	}
	if plan != nil {
		if len(sourceProjectIDs) == 0 {
			sourceProjectIDs = storedStringArray(plan.SourceProjectIDs)
		}
		if templateVersionID == nil {
			templateVersionID = plan.DocumentTemplateVersionID
		}
		if len(diagramSetIDs) == 0 {
			diagramSetIDs = diagramSetIDsFromPlanJSON(plan.PlanJSON)
		}
	}

	if len(sourceProjectIDs) > 0 {
		context.sourceProjectIDs, err = s.validateSourceProjectIDsWithDB(db, userID, sourceProjectIDs)
		if err != nil {
			return context, err
		}
	}
	if templateVersionID != nil {
		found, err := s.findTemplateVersionWithDB(db, userID, *templateVersionID)
		if err != nil {
			return context, err
		}
		id := found.ID
		context.documentTemplateVersionID = &id
	}
	if len(diagramSetIDs) > 0 {
		diagramRefs, err := s.findDiagramReferencesWithDB(db, userID, diagramSetIDs)
		if err != nil {
			return context, err
		}
		context.diagramUsages = mustMarshalValue(diagramUsagesForDiagramReferences(diagramRefs), "[]")
	}
	return context, nil
}

func (s *Service) proposalContextPlanWithDB(db *gorm.DB, userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	var plan models.DocCreationPlan
	err := db.Where("id = ? AND user_id = ?", planID, userID).First(&plan).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &plan, nil
}
