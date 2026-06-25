package doccreation

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) sourceProjectIDsForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) ([]string, error) {
	if proposal == nil {
		return []string{}, nil
	}

	sourceProjectIDs := sourceProjectIDsFromPatch(proposal.PatchJSON)
	if len(sourceProjectIDs) == 0 && proposal.PlanID != nil {
		var plan models.DocCreationPlan
		err := db.Where("id = ? AND user_id = ?", *proposal.PlanID, userID).First(&plan).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
		if err == nil {
			sourceProjectIDs = storedStringArray(plan.SourceProjectIDs)
		}
	}
	if len(sourceProjectIDs) == 0 {
		return []string{}, nil
	}
	return s.validateSourceProjectIDsWithDB(db, userID, sourceProjectIDs)
}

func (s *Service) templateVersionIDForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) (*uuid.UUID, error) {
	if proposal == nil {
		return nil, nil
	}

	templateVersionID, err := templateVersionIDFromPatch(proposal.PatchJSON)
	if err != nil {
		return nil, err
	}
	if templateVersionID != nil {
		found, err := s.findTemplateVersionWithDB(db, userID, *templateVersionID)
		if err != nil {
			return nil, err
		}
		id := found.ID
		return &id, nil
	}
	if proposal.PlanID == nil {
		return nil, nil
	}

	var plan models.DocCreationPlan
	err = db.Where("id = ? AND user_id = ?", *proposal.PlanID, userID).First(&plan).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	if plan.DocumentTemplateVersionID == nil {
		return nil, nil
	}
	found, err := s.findTemplateVersionWithDB(db, userID, *plan.DocumentTemplateVersionID)
	if err != nil {
		return nil, err
	}
	id := found.ID
	return &id, nil
}

func (s *Service) diagramUsagesForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) (string, error) {
	if proposal == nil {
		return "[]", nil
	}

	diagramSetIDs := diagramSetIDsFromPatch(proposal.PatchJSON)
	if len(diagramSetIDs) == 0 && proposal.PlanID != nil {
		var plan models.DocCreationPlan
		err := db.Where("id = ? AND user_id = ?", *proposal.PlanID, userID).First(&plan).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return "", err
		}
		if err == nil {
			diagramSetIDs = diagramSetIDsFromPlanJSON(plan.PlanJSON)
		}
	}
	if len(diagramSetIDs) == 0 {
		return "[]", nil
	}
	diagramRefs, err := s.findDiagramReferencesWithDB(db, userID, diagramSetIDs)
	if err != nil {
		return "", err
	}
	return mustMarshalValue(diagramUsagesForDiagramReferences(diagramRefs), "[]"), nil
}
