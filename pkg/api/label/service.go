// Package label implements Studio's owner-scoped labels: a lightweight
// organization dimension over cross-type creative assets (diagrams + docs).
//
// Task 202606010014-studio-user-creation-home / S7. Labels are owner-scoped
// (unique per (owner, name)); membership lives in per-type join tables with
// owner-consistency enforced on attach (label.owner == asset.owner == caller).
package label

import (
	"context"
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

// Service holds the label CRUD + membership logic, decoupled from the
// concrete storage engine behind Repository.
type Service struct {
	repo Repository
}

// NewService returns a label service bound to the given Repository.
func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// LabelWithCount is a label plus its total member count across asset types.
type LabelWithCount struct {
	models.StudioLabel
	Count int64
}

// ListLabels returns the caller's labels with member counts, name-ordered.
func (s *Service) ListLabels(ownerID uuid.UUID) ([]LabelWithCount, error) {
	ctx := context.Background()
	labels, err := s.repo.ListByOwner(ctx, ownerID)
	if err != nil {
		return nil, err
	}

	counts, err := s.repo.MemberCounts(ctx)
	if err != nil {
		return nil, err
	}

	out := make([]LabelWithCount, len(labels))
	for i := range labels {
		out[i] = LabelWithCount{StudioLabel: labels[i], Count: counts[labels[i].ID]}
	}
	return out, nil
}

// CreateLabel creates a new owner-scoped label. Duplicate (owner, name) → ErrLabelConflict.
func (s *Service) CreateLabel(ownerID uuid.UUID, name, color string) (*models.StudioLabel, error) {
	ctx := context.Background()
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, ErrInvalidName
	}
	if s.labelNameExists(ctx, ownerID, name, uuid.Nil) {
		return nil, ErrLabelConflict
	}
	label := models.StudioLabel{OwnerID: ownerID, Name: name, Color: strings.TrimSpace(color)}
	if err := s.repo.Create(ctx, &label); err != nil {
		if isUniqueViolation(err) {
			return nil, ErrLabelConflict
		}
		return nil, err
	}
	return &label, nil
}

// UpdateLabel renames / recolors a label the caller owns.
func (s *Service) UpdateLabel(ownerID, labelID uuid.UUID, name, color *string) (*models.StudioLabel, error) {
	ctx := context.Background()
	label, err := s.findOwnedLabel(ctx, ownerID, labelID)
	if err != nil {
		return nil, err
	}
	updates := map[string]any{}
	if name != nil {
		trimmed := strings.TrimSpace(*name)
		if trimmed == "" {
			return nil, ErrInvalidName
		}
		if trimmed != label.Name && s.labelNameExists(ctx, ownerID, trimmed, labelID) {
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
	if err := s.repo.UpdateFields(ctx, labelID, ownerID, updates); err != nil {
		if isUniqueViolation(err) {
			return nil, ErrLabelConflict
		}
		return nil, err
	}
	return s.findOwnedLabel(ctx, ownerID, labelID)
}

// DeleteLabel removes a label the caller owns. Memberships cascade via FK.
func (s *Service) DeleteLabel(ownerID, labelID uuid.UUID) error {
	ctx := context.Background()
	rowsAffected, err := s.repo.DeleteOwned(ctx, labelID, ownerID)
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return ErrLabelNotFound
	}
	return nil
}

// Attach attaches an asset to a label, enforcing owner consistency.
func (s *Service) Attach(ownerID, labelID uuid.UUID, assetType string, assetID uuid.UUID) error {
	ctx := context.Background()
	if _, err := s.findOwnedLabel(ctx, ownerID, labelID); err != nil {
		return err
	}
	if err := s.assertAssetOwned(ctx, ownerID, assetType, assetID); err != nil {
		return err
	}
	switch assetType {
	case AssetTypeDiagram:
		return s.repo.AttachDiagram(ctx, labelID, assetID)
	case AssetTypeDoc:
		return s.repo.AttachDocument(ctx, labelID, assetID)
	default:
		return ErrInvalidAsset
	}
}

// Detach removes an asset from a label (idempotent; no-op if absent).
func (s *Service) Detach(ownerID, labelID uuid.UUID, assetType string, assetID uuid.UUID) error {
	ctx := context.Background()
	if _, err := s.findOwnedLabel(ctx, ownerID, labelID); err != nil {
		return err
	}
	switch assetType {
	case AssetTypeDiagram:
		return s.repo.DetachDiagram(ctx, labelID, assetID)
	case AssetTypeDoc:
		return s.repo.DetachDocument(ctx, labelID, assetID)
	default:
		return ErrInvalidAsset
	}
}

// AssetIDsForLabel returns the diagram + document IDs carrying the given label,
// scoped to the caller's ownership of that label. Used by the Studio aggregate
// to filter assets by label. A non-owned / missing label yields ErrLabelNotFound.
func (s *Service) AssetIDsForLabel(ownerID, labelID uuid.UUID) (diagramIDs, docIDs []uuid.UUID, err error) {
	ctx := context.Background()
	if _, err = s.findOwnedLabel(ctx, ownerID, labelID); err != nil {
		return nil, nil, err
	}
	diagramIDs, err = s.repo.DiagramIDsForLabel(ctx, labelID)
	if err != nil {
		return nil, nil, err
	}
	docIDs, err = s.repo.DocumentIDsForLabel(ctx, labelID)
	if err != nil {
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
	ctx := context.Background()
	var rows []AssetLabelRow
	var err error
	switch assetType {
	case AssetTypeDiagram:
		rows, err = s.repo.LabelsForDiagramAssets(ctx, ownerID, assetIDs)
	case AssetTypeDoc:
		rows, err = s.repo.LabelsForDocumentAssets(ctx, ownerID, assetIDs)
	default:
		return nil, ErrInvalidAsset
	}
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		out[r.AssetID] = append(out[r.AssetID], r.LabelID)
	}
	return out, nil
}

// --- internal helpers ---

func (s *Service) findOwnedLabel(ctx context.Context, ownerID, labelID uuid.UUID) (*models.StudioLabel, error) {
	label, err := s.repo.FindOwned(ctx, labelID, ownerID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrLabelNotFound
		}
		return nil, err
	}
	return label, nil
}

func (s *Service) labelNameExists(ctx context.Context, ownerID uuid.UUID, name string, excludeID uuid.UUID) bool {
	count, err := s.repo.CountByOwnerAndName(ctx, ownerID, name, excludeID)
	if err != nil {
		return false
	}
	return count > 0
}

// assertAssetOwned confirms the asset exists and belongs to the caller. Diagram
// ownership = diagram_sets.owner_id; document ownership = created_by + parent
// collection.owner_id (mirrors doccollection.findOwnedDocument).
func (s *Service) assertAssetOwned(ctx context.Context, ownerID uuid.UUID, assetType string, assetID uuid.UUID) error {
	var count int64
	var err error
	switch assetType {
	case AssetTypeDiagram:
		count, err = s.repo.CountOwnedDiagram(ctx, ownerID, assetID)
	case AssetTypeDoc:
		count, err = s.repo.CountOwnedDocument(ctx, ownerID, assetID)
	default:
		return ErrInvalidAsset
	}
	if err != nil {
		return err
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
