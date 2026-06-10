// Package label implements Studio's owner-scoped labels: a lightweight
// organization dimension over cross-type creative assets (diagrams + docs).
//
// Task 202606010014-studio-user-creation-home / S7. Labels are owner-scoped
// (unique per (owner, name)); membership lives in per-type join tables with
// owner-consistency enforced on attach (label.owner == asset.owner == caller).
package label

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Asset type discriminators, aligned with the Studio aggregate's kinds.
const (
	AssetTypeDiagram = "diagram"
	AssetTypeDoc     = "doc"
)

// Service-level errors.
var (
	ErrLabelNotFound = errors.New("label not found")
	ErrLabelConflict = errors.New("label name already exists")
	ErrInvalidName   = errors.New("label name is required")
	ErrInvalidAsset  = errors.New("invalid asset type")
	// ErrAssetNotOwned covers both "asset does not exist" and "asset belongs to
	// another user" — collapsed so attach never leaks others' asset existence.
	ErrAssetNotOwned = errors.New("asset not found or not owned by caller")
)

// Service holds the DB-coupled label CRUD + membership logic.
type Service struct {
	db *gorm.DB
}

// NewService returns a label service bound to the given DB handle.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// LabelWithCount is a label plus its total member count across asset types.
type LabelWithCount struct {
	models.StudioLabel
	Count int64
}

// ListLabels returns the caller's labels with member counts, name-ordered.
func (s *Service) ListLabels(ownerID uuid.UUID) ([]LabelWithCount, error) {
	var labels []models.StudioLabel
	if err := s.db.Where("owner_id = ?", ownerID).
		Order("name ASC").Find(&labels).Error; err != nil {
		return nil, err
	}

	counts := make(map[uuid.UUID]int64, len(labels))
	type row struct {
		LabelID uuid.UUID
		N       int64
	}
	for _, table := range []string{"label_diagram_sets", "label_documents"} {
		var rows []row
		if err := s.db.Table(table).
			Select("label_id, COUNT(*) AS n").
			Group("label_id").Scan(&rows).Error; err != nil {
			return nil, err
		}
		for _, r := range rows {
			counts[r.LabelID] += r.N
		}
	}

	out := make([]LabelWithCount, len(labels))
	for i := range labels {
		out[i] = LabelWithCount{StudioLabel: labels[i], Count: counts[labels[i].ID]}
	}
	return out, nil
}

// CreateLabel creates a new owner-scoped label. Duplicate (owner, name) → ErrLabelConflict.
func (s *Service) CreateLabel(ownerID uuid.UUID, name, color string) (*models.StudioLabel, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, ErrInvalidName
	}
	if s.labelNameExists(ownerID, name, uuid.Nil) {
		return nil, ErrLabelConflict
	}
	label := models.StudioLabel{OwnerID: ownerID, Name: name, Color: strings.TrimSpace(color)}
	if err := s.db.Create(&label).Error; err != nil {
		if isUniqueViolation(err) {
			return nil, ErrLabelConflict
		}
		return nil, err
	}
	return &label, nil
}

// UpdateLabel renames / recolors a label the caller owns.
func (s *Service) UpdateLabel(ownerID, labelID uuid.UUID, name, color *string) (*models.StudioLabel, error) {
	label, err := s.findOwnedLabel(ownerID, labelID)
	if err != nil {
		return nil, err
	}
	updates := map[string]any{}
	if name != nil {
		trimmed := strings.TrimSpace(*name)
		if trimmed == "" {
			return nil, ErrInvalidName
		}
		if trimmed != label.Name && s.labelNameExists(ownerID, trimmed, labelID) {
			return nil, ErrLabelConflict
		}
		updates["name"] = trimmed
	}
	if color != nil {
		updates["color"] = strings.TrimSpace(*color)
	}
	if len(updates) == 0 {
		return label, nil
	}
	if err := s.db.Model(&models.StudioLabel{}).
		Where("id = ? AND owner_id = ?", labelID, ownerID).
		Updates(updates).Error; err != nil {
		if isUniqueViolation(err) {
			return nil, ErrLabelConflict
		}
		return nil, err
	}
	return s.findOwnedLabel(ownerID, labelID)
}

// DeleteLabel removes a label the caller owns. Memberships cascade via FK.
func (s *Service) DeleteLabel(ownerID, labelID uuid.UUID) error {
	res := s.db.Where("id = ? AND owner_id = ?", labelID, ownerID).Delete(&models.StudioLabel{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrLabelNotFound
	}
	return nil
}

// Attach attaches an asset to a label, enforcing owner consistency.
func (s *Service) Attach(ownerID, labelID uuid.UUID, assetType string, assetID uuid.UUID) error {
	if _, err := s.findOwnedLabel(ownerID, labelID); err != nil {
		return err
	}
	if err := s.assertAssetOwned(ownerID, assetType, assetID); err != nil {
		return err
	}
	switch assetType {
	case AssetTypeDiagram:
		row := models.LabelDiagramSet{LabelID: labelID, DiagramSetID: assetID}
		return s.db.Where(row).FirstOrCreate(&row).Error
	case AssetTypeDoc:
		row := models.LabelDocument{LabelID: labelID, DocumentID: assetID}
		return s.db.Where(row).FirstOrCreate(&row).Error
	default:
		return ErrInvalidAsset
	}
}

// Detach removes an asset from a label (idempotent; no-op if absent).
func (s *Service) Detach(ownerID, labelID uuid.UUID, assetType string, assetID uuid.UUID) error {
	if _, err := s.findOwnedLabel(ownerID, labelID); err != nil {
		return err
	}
	switch assetType {
	case AssetTypeDiagram:
		return s.db.Where("label_id = ? AND diagram_set_id = ?", labelID, assetID).
			Delete(&models.LabelDiagramSet{}).Error
	case AssetTypeDoc:
		return s.db.Where("label_id = ? AND document_id = ?", labelID, assetID).
			Delete(&models.LabelDocument{}).Error
	default:
		return ErrInvalidAsset
	}
}

// AssetIDsForLabel returns the diagram + document IDs carrying the given label,
// scoped to the caller's ownership of that label. Used by the Studio aggregate
// to filter assets by label. A non-owned / missing label yields ErrLabelNotFound.
func (s *Service) AssetIDsForLabel(ownerID, labelID uuid.UUID) (diagramIDs, docIDs []uuid.UUID, err error) {
	if _, err = s.findOwnedLabel(ownerID, labelID); err != nil {
		return nil, nil, err
	}
	if err := s.db.Model(&models.LabelDiagramSet{}).
		Where("label_id = ?", labelID).
		Pluck("diagram_set_id", &diagramIDs).Error; err != nil {
		return nil, nil, err
	}
	if err := s.db.Model(&models.LabelDocument{}).
		Where("label_id = ?", labelID).
		Pluck("document_id", &docIDs).Error; err != nil {
		return nil, nil, err
	}
	return diagramIDs, docIDs, nil
}

// LabelsForAssets returns, for the caller's labels, which label IDs are attached
// to each asset id — keyed by asset id string. Used to decorate Studio cards.
func (s *Service) LabelsForAssets(ownerID uuid.UUID, assetType string, assetIDs []uuid.UUID) (map[uuid.UUID][]uuid.UUID, error) {
	out := make(map[uuid.UUID][]uuid.UUID)
	if len(assetIDs) == 0 {
		return out, nil
	}
	type row struct {
		AssetID uuid.UUID
		LabelID uuid.UUID
	}
	var rows []row
	switch assetType {
	case AssetTypeDiagram:
		if err := s.db.Table("label_diagram_sets AS m").
			Select("m.diagram_set_id AS asset_id, m.label_id AS label_id").
			Joins("JOIN studio_labels l ON l.id = m.label_id AND l.owner_id = ?", ownerID).
			Where("m.diagram_set_id IN ?", assetIDs).Scan(&rows).Error; err != nil {
			return nil, err
		}
	case AssetTypeDoc:
		if err := s.db.Table("label_documents AS m").
			Select("m.document_id AS asset_id, m.label_id AS label_id").
			Joins("JOIN studio_labels l ON l.id = m.label_id AND l.owner_id = ?", ownerID).
			Where("m.document_id IN ?", assetIDs).Scan(&rows).Error; err != nil {
			return nil, err
		}
	default:
		return nil, ErrInvalidAsset
	}
	for _, r := range rows {
		out[r.AssetID] = append(out[r.AssetID], r.LabelID)
	}
	return out, nil
}

// --- internal helpers ---

func (s *Service) findOwnedLabel(ownerID, labelID uuid.UUID) (*models.StudioLabel, error) {
	var label models.StudioLabel
	if err := s.db.First(&label, "id = ? AND owner_id = ?", labelID, ownerID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrLabelNotFound
		}
		return nil, err
	}
	return &label, nil
}

func (s *Service) labelNameExists(ownerID uuid.UUID, name string, excludeID uuid.UUID) bool {
	q := s.db.Model(&models.StudioLabel{}).Where("owner_id = ? AND name = ?", ownerID, name)
	if excludeID != uuid.Nil {
		q = q.Where("id <> ?", excludeID)
	}
	var count int64
	if err := q.Count(&count).Error; err != nil {
		return false
	}
	return count > 0
}

// assertAssetOwned confirms the asset exists and belongs to the caller. Diagram
// ownership = diagram_sets.owner_id; document ownership = created_by + parent
// collection.owner_id (mirrors doccollection.findOwnedDocument).
func (s *Service) assertAssetOwned(ownerID uuid.UUID, assetType string, assetID uuid.UUID) error {
	var count int64
	switch assetType {
	case AssetTypeDiagram:
		if err := s.db.Model(&models.DiagramSet{}).
			Where("id = ? AND owner_id = ?", assetID, ownerID).
			Count(&count).Error; err != nil {
			return err
		}
	case AssetTypeDoc:
		if err := s.db.Table("documents d").
			Joins("JOIN document_collections dc ON dc.id = d.collection_id").
			Where("d.id = ? AND d.created_by = ? AND dc.owner_id = ?", assetID, ownerID, ownerID).
			Count(&count).Error; err != nil {
			return err
		}
	default:
		return ErrInvalidAsset
	}
	if count == 0 {
		return ErrAssetNotOwned
	}
	return nil
}

func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	// Postgres: "duplicate key value violates unique constraint"; sqlite: "UNIQUE constraint failed".
	return strings.Contains(msg, "duplicate key") || strings.Contains(msg, "unique constraint")
}
