package doccreation

import (
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

func (s *Service) validateSourceProjectIDs(userID uuid.UUID, raw []string) ([]string, error) {
	return s.validateSourceProjectIDsWithDB(s.db, userID, raw)
}

func (s *Service) validateSourceProjectIDsWithDB(db *gorm.DB, userID uuid.UUID, raw []string) ([]string, error) {
	if len(raw) == 0 {
		return []string{}, nil
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, value := range raw {
		projectID, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		key := projectID.String()
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}

		var count int64
		if err := db.Model(&models.Project{}).
			Where("id = ?", projectID).
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
			Count(&count).Error; err != nil {
			return nil, err
		}
		if count == 0 {
			return nil, ErrProjectNotFound
		}
		out = append(out, key)
	}
	return out, nil
}
