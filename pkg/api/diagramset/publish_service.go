package diagramset

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
)

// Publish exposes the caller's current DiagramSet source through
// published_version_id. It snapshots the main-table source first when the
// latest version row does not already carry that exact body.
func (s *Service) Publish(userID, id uuid.UUID, expectedVersionNo int) (*models.DiagramSet, error) {
	err := s.db.Transaction(func(tx *gorm.DB) error {
		var locked models.DiagramSet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&locked, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if locked.SourceKind == models.DiagramSourceBuiltin {
			return ErrBuiltinReadOnly
		}
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(locked.OwnerID)) {
			return ErrNotFound
		}
		if locked.LatestVersionNo != expectedVersionNo {
			return ErrVersionConflict
		}

		publishedVersion, err := ensureCurrentDiagramSourceVersion(tx, &locked, userID)
		if err != nil {
			return err
		}

		res := tx.Model(&models.DiagramSet{}).
			Where("id = ?", id).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"latest_version_no":    locked.LatestVersionNo,
				"visibility":           models.VisibilityPublic,
				"published_version_id": publishedVersion.ID,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrNotFound
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.Get(userID, id)
}

// Unpublish removes a user DiagramSet from the public scope without deleting
// versions or owner drafts.
func (s *Service) Unpublish(userID, id uuid.UUID) (*models.DiagramSet, error) {
	err := s.db.Transaction(func(tx *gorm.DB) error {
		var locked models.DiagramSet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&locked, "id = ?", id).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if locked.SourceKind == models.DiagramSourceBuiltin {
			return ErrBuiltinReadOnly
		}
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(locked.OwnerID)) {
			return ErrNotFound
		}
		res := tx.Model(&models.DiagramSet{}).
			Where("id = ?", id).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"visibility":           models.VisibilityPrivate,
				"published_version_id": nil,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrNotFound
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.Get(userID, id)
}

func ensureCurrentDiagramSourceVersion(tx *gorm.DB, row *models.DiagramSet, userID uuid.UUID) (*models.DiagramSetVersion, error) {
	if row.LatestVersionNo > 0 {
		var latest models.DiagramSetVersion
		err := tx.Where("diagram_set_id = ? AND version_no = ?", row.ID, row.LatestVersionNo).
			First(&latest).Error
		if err == nil && latest.TemplateBody == row.Source && stringPtrEqual(latest.IR, row.IR) {
			return &latest, nil
		}
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}

	var maxVersionNo int
	if err := tx.Model(&models.DiagramSetVersion{}).
		Where("diagram_set_id = ?", row.ID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersionNo).Error; err != nil {
		return nil, err
	}

	nextVersionNo := maxVersionNo + 1
	if row.LatestVersionNo > maxVersionNo {
		nextVersionNo = row.LatestVersionNo
	}
	if nextVersionNo < 1 {
		nextVersionNo = 1
	}
	isDefault := nextVersionNo == 1
	if isDefault {
		if err := tx.Model(&models.DiagramSetVersion{}).
			Where("diagram_set_id = ?", row.ID).
			Update("is_default", false).Error; err != nil {
			return nil, err
		}
	}

	version := models.DiagramSetVersion{
		DiagramSetID:    row.ID,
		VersionNo:       nextVersionNo,
		Title:           row.Name,
		TemplateBody:    row.Source,
		IR:              cloneStringPtr(row.IR),
		ContentSchema:   "{}",
		ThemeConfig:     "{}",
		ValidationRules: "{}",
		IsDefault:       isDefault,
		CreatedBy:       &userID,
	}
	if err := tx.Create(&version).Error; err != nil {
		return nil, err
	}
	row.LatestVersionNo = nextVersionNo
	return &version, nil
}
