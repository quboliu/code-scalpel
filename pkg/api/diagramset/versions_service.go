package diagramset

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
)

// ErrInvalidJSONPayload signals that a JSON field could not be normalized.
var ErrInvalidJSONPayload = errors.New("invalid JSON payload")

// ListVersions returns every version of a DiagramSet, descending by version_no.
// Builtin diagrams have at minimum a v1 row backfilled by
// EnsureBuiltinDiagramSetVersions.
func (s *Service) ListVersions(userID, diagramSetID uuid.UUID) ([]models.DiagramSetVersion, error) {
	diagram, err := s.Get(userID, diagramSetID)
	if err != nil {
		return nil, err
	}
	query := s.db.Where("diagram_set_id = ?", diagramSetID)
	if !canReadAllDiagramVersions(diagram, userID) {
		if diagram.PublishedVersionID == nil {
			return nil, ErrNotFound
		}
		query = query.Where("id = ?", *diagram.PublishedVersionID)
	}
	var versions []models.DiagramSetVersion
	if err := query.
		Order("version_no DESC").
		Find(&versions).Error; err != nil {
		return nil, fmt.Errorf("list versions: %w", err)
	}
	return versions, nil
}

// GetVersion returns one version by id.
func (s *Service) GetVersion(userID, diagramSetID, versionID uuid.UUID) (*models.DiagramSetVersion, error) {
	diagram, err := s.Get(userID, diagramSetID)
	if err != nil {
		return nil, err
	}
	var v models.DiagramSetVersion
	if err := s.db.Where("id = ? AND diagram_set_id = ?", versionID, diagramSetID).
		First(&v).Error; err != nil {
		return nil, err
	}
	if !canReadAllDiagramVersions(diagram, userID) {
		if diagram.PublishedVersionID == nil || v.ID != *diagram.PublishedVersionID {
			return nil, ErrNotFound
		}
	}
	return &v, nil
}

// CreateVersion appends a new immutable version. Auto-increments version_no
// based on MAX(version_no) within the parent's children. If IsDefault is true
// (or the new version is v1), clears IsDefault on siblings first.
//
// task 202605190202 fixes:
//   - builtin guard: rejects with ErrBuiltinReadOnly before any write
//   - concurrency: SELECT FOR UPDATE on the parent row so two concurrent
//     saves can't race on MAX(version_no) or overwrite each other's source
func (s *Service) CreateVersion(
	userID uuid.UUID,
	diagramSetID uuid.UUID,
	req CreateDiagramSetVersionRequest,
) (*models.DiagramSetVersion, error) {
	// Outside-tx existence + builtin guard. Cheap fast-path; the tx will
	// re-read with a row lock anyway.
	if _, err := s.getMutableDiagramSet(userID, diagramSetID, "create_version"); err != nil {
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
	irJSON, err := normalizeOptionalJSON(req.IR)
	if err != nil {
		return nil, err
	}

	var created models.DiagramSetVersion
	err = s.db.Transaction(func(tx *gorm.DB) error {
		// SELECT FOR UPDATE on the parent — serializes concurrent
		// CreateVersion against the same diagram_set, so the MAX(version_no)
		// read and the main-table source overwrite are atomic.
		var locked models.DiagramSet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			First(&locked, "id = ?", diagramSetID).Error; err != nil {
			return err
		}
		// Re-check inside lock — defensive against TOCTOU if the row turned
		// builtin between the outside Get and the transaction start.
		if locked.SourceKind == models.DiagramSourceBuiltin {
			return ErrBuiltinReadOnly
		}
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(locked.OwnerID)) {
			return ErrNotFound
		}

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
			IR:                irJSON,
			ThemeConfig:       themeConfig,
			ValidationRules:   validationRules,
			IsDefault:         isDefault,
			CreatedBy:         &userID,
		}
		if err := tx.Create(&v).Error; err != nil {
			return err
		}

		// 同步刷主表 source 为最新版本的 body（"latest 快照"语义），
		// 同时更新 latest_version_no。行锁已持有，无竞态。
		if err := tx.Model(&models.DiagramSet{}).
			Where("id = ?", diagramSetID).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"source":            req.TemplateBody,
				"ir":                irJSON,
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

func normalizeOptionalJSON(raw json.RawMessage) (*string, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	var decoded any
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return nil, ErrInvalidJSONPayload
	}
	if decoded == nil {
		return nil, nil
	}
	out, err := json.Marshal(decoded)
	if err != nil {
		return nil, ErrInvalidJSONPayload
	}
	s := string(out)
	return &s, nil
}
