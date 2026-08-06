package label

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository builds a Repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

func (r *gormRepository) ListByOwner(ctx context.Context, ownerID uuid.UUID) ([]models.StudioLabel, error) {
	var labels []models.StudioLabel
	if err := r.db.WithContext(ctx).Where("owner_id = ?", ownerID).
		Order("name ASC").Find(&labels).Error; err != nil {
		return nil, err
	}
	return labels, nil
}

func (r *gormRepository) MemberCounts(ctx context.Context) (map[uuid.UUID]int64, error) {
	type row struct {
		LabelID uuid.UUID
		N       int64
	}
	counts := make(map[uuid.UUID]int64)
	for _, table := range []string{"label_diagram_sets", "label_documents"} {
		var rows []row
		if err := r.db.WithContext(ctx).Table(table).
			Select("label_id, COUNT(*) AS n").
			Group("label_id").Scan(&rows).Error; err != nil {
			return nil, err
		}
		for _, rr := range rows {
			counts[rr.LabelID] += rr.N
		}
	}
	return counts, nil
}

func (r *gormRepository) FindOwned(ctx context.Context, labelID, ownerID uuid.UUID) (*models.StudioLabel, error) {
	var label models.StudioLabel
	if err := r.db.WithContext(ctx).First(&label, "id = ? AND owner_id = ?", labelID, ownerID).Error; err != nil {
		return nil, err
	}
	return &label, nil
}

func (r *gormRepository) CountByOwnerAndName(ctx context.Context, ownerID uuid.UUID, name string, excludeID uuid.UUID) (int64, error) {
	q := r.db.WithContext(ctx).Model(&models.StudioLabel{}).Where("owner_id = ? AND name = ?", ownerID, name)
	if excludeID != uuid.Nil {
		q = q.Where("id <> ?", excludeID)
	}
	var count int64
	if err := q.Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) Create(ctx context.Context, label *models.StudioLabel) error {
	return r.db.WithContext(ctx).Create(label).Error
}

func (r *gormRepository) UpdateFields(ctx context.Context, labelID, ownerID uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.StudioLabel{}).
		Where("id = ? AND owner_id = ?", labelID, ownerID).
		Updates(updates).Error
}

func (r *gormRepository) DeleteOwned(ctx context.Context, labelID, ownerID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).Where("id = ? AND owner_id = ?", labelID, ownerID).Delete(&models.StudioLabel{})
	if res.Error != nil {
		return 0, res.Error
	}
	return res.RowsAffected, nil
}

func (r *gormRepository) AttachDiagram(ctx context.Context, labelID, diagramSetID uuid.UUID) error {
	row := models.LabelDiagramSet{LabelID: labelID, DiagramSetID: diagramSetID}
	return r.db.WithContext(ctx).Where(row).FirstOrCreate(&row).Error
}

func (r *gormRepository) AttachDocument(ctx context.Context, labelID, documentID uuid.UUID) error {
	row := models.LabelDocument{LabelID: labelID, DocumentID: documentID}
	return r.db.WithContext(ctx).Where(row).FirstOrCreate(&row).Error
}

func (r *gormRepository) DetachDiagram(ctx context.Context, labelID, diagramSetID uuid.UUID) error {
	return r.db.WithContext(ctx).Where("label_id = ? AND diagram_set_id = ?", labelID, diagramSetID).
		Delete(&models.LabelDiagramSet{}).Error
}

func (r *gormRepository) DetachDocument(ctx context.Context, labelID, documentID uuid.UUID) error {
	return r.db.WithContext(ctx).Where("label_id = ? AND document_id = ?", labelID, documentID).
		Delete(&models.LabelDocument{}).Error
}

func (r *gormRepository) DiagramIDsForLabel(ctx context.Context, labelID uuid.UUID) ([]uuid.UUID, error) {
	var ids []uuid.UUID
	if err := r.db.WithContext(ctx).Model(&models.LabelDiagramSet{}).
		Where("label_id = ?", labelID).
		Pluck("diagram_set_id", &ids).Error; err != nil {
		return nil, err
	}
	return ids, nil
}

func (r *gormRepository) DocumentIDsForLabel(ctx context.Context, labelID uuid.UUID) ([]uuid.UUID, error) {
	var ids []uuid.UUID
	if err := r.db.WithContext(ctx).Model(&models.LabelDocument{}).
		Where("label_id = ?", labelID).
		Pluck("document_id", &ids).Error; err != nil {
		return nil, err
	}
	return ids, nil
}

func (r *gormRepository) LabelsForDiagramAssets(ctx context.Context, ownerID uuid.UUID, assetIDs []uuid.UUID) ([]AssetLabelRow, error) {
	var rows []AssetLabelRow
	if err := r.db.WithContext(ctx).Table("label_diagram_sets AS m").
		Select("m.diagram_set_id AS asset_id, m.label_id AS label_id").
		Joins("JOIN studio_labels l ON l.id = m.label_id AND l.owner_id = ?", ownerID).
		Where("m.diagram_set_id IN ?", assetIDs).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) LabelsForDocumentAssets(ctx context.Context, ownerID uuid.UUID, assetIDs []uuid.UUID) ([]AssetLabelRow, error) {
	var rows []AssetLabelRow
	if err := r.db.WithContext(ctx).Table("label_documents AS m").
		Select("m.document_id AS asset_id, m.label_id AS label_id").
		Joins("JOIN studio_labels l ON l.id = m.label_id AND l.owner_id = ?", ownerID).
		Where("m.document_id IN ?", assetIDs).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *gormRepository) CountOwnedDiagram(ctx context.Context, ownerID, assetID uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.DiagramSet{}).
		Where("id = ? AND owner_id = ?", assetID, ownerID).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) CountOwnedDocument(ctx context.Context, ownerID, assetID uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Table("documents d").
		Joins("JOIN document_collections dc ON dc.id = d.collection_id").
		Where("d.id = ? AND d.created_by = ? AND dc.owner_id = ?", assetID, ownerID, ownerID).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}
