// Package diagramvisibility resolves the source a viewer is entitled to read.
package diagramvisibility

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// FindVisible loads a diagram visible to viewer and projects public user
// diagrams to their frozen published version. Owners retain their draft view.
// A missing or foreign published-version pointer fails closed.
func FindVisible(ctx context.Context, db *gorm.DB, viewer, id uuid.UUID) (*models.DiagramSet, error) {
	var row models.DiagramSet
	scope := assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(viewer)
	if viewer == uuid.Nil {
		scope = assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Public()
	}
	if err := db.WithContext(ctx).
		Where("id = ?", id).
		Scopes(scope.Gorm()).
		First(&row).Error; err != nil {
		return nil, err
	}
	if viewer != uuid.Nil && row.OwnerID == viewer {
		return &row, nil
	}
	trustedBuiltin, err := isTrustedBuiltin(ctx, db, &row)
	if err != nil {
		return nil, err
	}
	if trustedBuiltin {
		return &row, nil
	}
	if row.PublishedVersionID == nil {
		return nil, gorm.ErrRecordNotFound
	}
	var version models.DiagramSetVersion
	if err := db.WithContext(ctx).
		Where("id = ? AND diagram_set_id = ?", *row.PublishedVersionID, row.ID).
		First(&version).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, gorm.ErrRecordNotFound
		}
		return nil, err
	}
	row.Source = version.TemplateBody
	row.IR = cloneStringPtr(version.IR)
	row.Thumbnail = ""
	row.ThumbnailStatus = models.ThumbnailPending
	return &row, nil
}

// ProjectPublicRows projects Market rows to frozen public content. Rows without
// a valid published snapshot are omitted rather than falling back to current
// source. Market has no owner viewer, so every non-builtin row is public-read.
func ProjectPublicRows(ctx context.Context, db *gorm.DB, rows []models.DiagramSet) ([]models.DiagramSet, error) {
	if len(rows) == 0 {
		return rows, nil
	}
	ids := make([]uuid.UUID, 0, len(rows))
	seen := make(map[uuid.UUID]struct{}, len(rows))
	for i := range rows {
		if rows[i].PublishedVersionID == nil {
			continue
		}
		id := *rows[i].PublishedVersionID
		if _, ok := seen[id]; !ok {
			seen[id] = struct{}{}
			ids = append(ids, id)
		}
	}
	versions := make(map[uuid.UUID]models.DiagramSetVersion, len(ids))
	if len(ids) > 0 {
		var loaded []models.DiagramSetVersion
		if err := db.WithContext(ctx).Where("id IN ?", ids).Find(&loaded).Error; err != nil {
			return nil, err
		}
		for _, version := range loaded {
			versions[version.ID] = version
		}
	}
	projected := make([]models.DiagramSet, 0, len(rows))
	for i := range rows {
		row := rows[i]
		trustedBuiltin, err := isTrustedBuiltin(ctx, db, &row)
		if err != nil {
			return nil, err
		}
		if trustedBuiltin {
			projected = append(projected, row)
			continue
		}
		if row.PublishedVersionID == nil {
			continue
		}
		version, ok := versions[*row.PublishedVersionID]
		if !ok || version.DiagramSetID != row.ID {
			continue
		}
		row.Source = version.TemplateBody
		row.IR = cloneStringPtr(version.IR)
		row.Thumbnail = ""
		row.ThumbnailStatus = models.ThumbnailPending
		projected = append(projected, row)
	}
	return projected, nil
}

// isTrustedBuiltin retains the legacy NULL-owner builtin rows and the current
// platform-account-owned builtin rows. SourceKind alone is provenance, not an
// untrusted caller-controlled bypass to unpublished source.
func isTrustedBuiltin(ctx context.Context, db *gorm.DB, row *models.DiagramSet) (bool, error) {
	if row.SourceKind != models.DiagramSourceBuiltin {
		return false, nil
	}
	if row.OwnerID == uuid.Nil {
		return true, nil
	}
	var user models.User
	if err := db.WithContext(ctx).Select("id").Where("id = ? AND email = ?", row.OwnerID, assetcore.PlatformAccountEmail).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

func cloneStringPtr(in *string) *string {
	if in == nil {
		return nil
	}
	value := *in
	return &value
}
