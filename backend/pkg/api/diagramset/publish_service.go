package diagramset

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
)

// Publish exposes the caller's current DiagramSet source through
// published_version_id. It snapshots the main-table source first when the
// latest version row does not already carry that exact body.
func (s *Service) Publish(userID, id uuid.UUID, expectedVersionNo int) (*models.DiagramSet, error) {
	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		locked, err := tx.LockDiagramSetForUpdate(context.Background(), id)
		if err != nil {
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

		publishedVersion, err := ensureCurrentDiagramSourceVersion(tx, locked, userID)
		if err != nil {
			return err
		}

		rowsAffected, err := tx.UpdateOwnedDiagramSetFields(context.Background(), userID, id, map[string]any{
			"latest_version_no":    locked.LatestVersionNo,
			"visibility":           models.VisibilityPublic,
			"published_version_id": publishedVersion.ID,
		})
		if err != nil {
			return err
		}
		if rowsAffected == 0 {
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
	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		locked, err := tx.LockDiagramSetForUpdate(context.Background(), id)
		if err != nil {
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
		rowsAffected, err := tx.UpdateOwnedDiagramSetFields(context.Background(), userID, id, map[string]any{
			"visibility":           models.VisibilityPrivate,
			"published_version_id": nil,
		})
		if err != nil {
			return err
		}
		if rowsAffected == 0 {
			return ErrNotFound
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.Get(userID, id)
}

func ensureCurrentDiagramSourceVersion(tx Repository, row *models.DiagramSet, userID uuid.UUID) (*models.DiagramSetVersion, error) {
	if row.LatestVersionNo > 0 {
		latest, err := tx.FindVersionByDiagramSetAndNo(context.Background(), row.ID, row.LatestVersionNo)
		if err == nil && latest.TemplateBody == row.Source && stringPtrEqual(latest.IR, row.IR) {
			return latest, nil
		}
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}

	maxVersionNo, err := tx.MaxVersionNo(context.Background(), row.ID)
	if err != nil {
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
		if err := tx.ClearDefaultVersion(context.Background(), row.ID); err != nil {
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
	if err := tx.CreateDiagramSetVersion(context.Background(), &version); err != nil {
		return nil, err
	}
	row.LatestVersionNo = nextVersionNo
	return &version, nil
}
