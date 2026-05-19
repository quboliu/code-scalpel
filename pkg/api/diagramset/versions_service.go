package diagramset

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ErrInvalidJSONPayload signals that a JSON field could not be normalized.
var ErrInvalidJSONPayload = errors.New("invalid JSON payload")

// ListVersions returns every version of a DiagramSet, descending by version_no.
// Builtin diagrams have at minimum a v1 row backfilled by
// EnsureBuiltinDiagramSetVersions.
func (s *Service) ListVersions(diagramSetID uuid.UUID) ([]models.DiagramSetVersion, error) {
	if _, err := s.Get(diagramSetID); err != nil {
		return nil, err
	}
	var versions []models.DiagramSetVersion
	if err := s.db.Where("diagram_set_id = ?", diagramSetID).
		Order("version_no DESC").
		Find(&versions).Error; err != nil {
		return nil, fmt.Errorf("list versions: %w", err)
	}
	return versions, nil
}

// GetVersion returns one version by id.
func (s *Service) GetVersion(diagramSetID, versionID uuid.UUID) (*models.DiagramSetVersion, error) {
	if _, err := s.Get(diagramSetID); err != nil {
		return nil, err
	}
	var v models.DiagramSetVersion
	if err := s.db.Where("id = ? AND diagram_set_id = ?", versionID, diagramSetID).
		First(&v).Error; err != nil {
		return nil, err
	}
	return &v, nil
}

// CreateVersion appends a new immutable version. Auto-increments version_no
// based on MAX(version_no) within the parent's children. If IsDefault is true
// (or the new version is v1), clears IsDefault on siblings first.
//
// Mirrors templates.Service.CreateVersion semantics, modulo:
//   - userID is the new version's created_by (may be nil if anonymous test)
//   - parent ownership is NOT enforced here; callers decide whether to allow
//     versioning on builtin (typically: forbid, force "复制为我的" first)
func (s *Service) CreateVersion(
	diagramSetID uuid.UUID,
	userID *uuid.UUID,
	req CreateDiagramSetVersionRequest,
) (*models.DiagramSetVersion, error) {
	parent, err := s.Get(diagramSetID)
	if err != nil {
		return nil, err
	}

	contentSchema, err := normalizeJSON(req.ContentSchema, "{}")
	if err != nil {
		return nil, err
	}
	themeConfig, err := normalizeJSON(req.ThemeConfig, "{}")
	if err != nil {
		return nil, err
	}
	validationRules, err := normalizeJSON(req.ValidationRules, "{}")
	if err != nil {
		return nil, err
	}
	var contentJSON *string
	if len(req.ContentJSON) > 0 {
		normalized, err := normalizeJSON(req.ContentJSON, "")
		if err != nil {
			return nil, err
		}
		if normalized != "" {
			contentJSON = &normalized
		}
	}

	var created models.DiagramSetVersion
	err = s.db.Transaction(func(tx *gorm.DB) error {
		var maxVersionNo int
		if err := tx.Model(&models.DiagramSetVersion{}).
			Where("diagram_set_id = ?", diagramSetID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersionNo).Error; err != nil {
			return err
		}
		nextVersionNo := maxVersionNo + 1
		isDefault := req.IsDefault || nextVersionNo == 1

		if isDefault {
			if err := tx.Model(&models.DiagramSetVersion{}).
				Where("diagram_set_id = ?", diagramSetID).
				Update("is_default", false).Error; err != nil {
				return err
			}
		}

		v := models.DiagramSetVersion{
			DiagramSetID:      diagramSetID,
			VersionNo:         nextVersionNo,
			Title:             req.Title,
			SystemPrompt:      req.SystemPrompt,
			InstructionPrompt: req.InstructionPrompt,
			ContentSchema:     contentSchema,
			TemplateBody:      req.TemplateBody,
			ContentJSON:       contentJSON,
			ThemeConfig:       themeConfig,
			ValidationRules:   validationRules,
			IsDefault:         isDefault,
			CreatedBy:         userID,
		}
		if err := tx.Create(&v).Error; err != nil {
			return err
		}

		// 同步刷主表 source 为最新版本的 body（"latest 快照"语义），
		// 同时更新 latest_version_no。
		if err := tx.Model(&models.DiagramSet{}).
			Where("id = ?", parent.ID).
			Updates(map[string]any{
				"source":            req.TemplateBody,
				"latest_version_no": nextVersionNo,
			}).Error; err != nil {
			return err
		}

		created = v
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &created, nil
}

func normalizeJSON(raw json.RawMessage, fallback string) (string, error) {
	if len(raw) == 0 {
		return fallback, nil
	}
	var decoded any
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return "", ErrInvalidJSONPayload
	}
	out, err := json.Marshal(decoded)
	if err != nil {
		return "", ErrInvalidJSONPayload
	}
	return string(out), nil
}
