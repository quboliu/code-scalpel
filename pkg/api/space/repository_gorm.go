package space

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// WithinTx runs fn against a Repository bound to a single database transaction.
func (r *gormRepository) WithinTx(ctx context.Context, fn func(tx Repository) error) error {
	return r.db.WithContext(ctx).Transaction(func(txDB *gorm.DB) error {
		return fn(&gormRepository{db: txDB})
	})
}

// ---------- ProjectSpaceItem ----------

func (r *gormRepository) FindItemByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).Where("id = ?", id).First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindOwnedItemByID(ctx context.Context, id, ownerID uuid.UUID) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).Where("id = ? AND owner_id = ?", id, ownerID).First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindVisibleItemByID(ctx context.Context, id, projectID, userID uuid.UUID) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND (visibility = ? OR owner_id = ?)", id, projectID, models.SpaceVisibilityProject, userID).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindItemByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).Where("project_id = ? AND path = ?", projectID, path).First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindVisibleItemByProjectPath(ctx context.Context, projectID, userID uuid.UUID, path string) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Where("project_id = ? AND path = ?", projectID, path).
		Where("visibility = ? OR owner_id = ?", models.SpaceVisibilityProject, userID).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindLiveItemByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Where("project_id = ? AND deleted_at IS NULL AND path = ?", projectID, path).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) LockLiveItemByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("project_id = ? AND deleted_at IS NULL AND path = ?", projectID, path).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindLiveItemByIDAndProject(ctx context.Context, id, projectID uuid.UUID) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND deleted_at IS NULL", id, projectID).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindItemPathLtreeByProjectPath(ctx context.Context, projectID uuid.UUID, path string) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Select("path_ltree").
		Where("project_id = ? AND path = ?", projectID, path).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) FindItemPathLtreeByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Select("path_ltree").
		Where("id = ?", id).
		First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *gormRepository) ListVisibleItemsForTree(ctx context.Context, projectID, userID uuid.UUID) ([]models.ProjectSpaceItem, error) {
	var items []models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).
		Where("project_id = ? AND (visibility = ? OR owner_id = ?)", projectID, models.SpaceVisibilityProject, userID).
		Order("path ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *gormRepository) ListSubtreeForUpdate(ctx context.Context, projectID uuid.UUID, dirPath string) ([]models.ProjectSpaceItem, error) {
	var items []models.ProjectSpaceItem
	if err := r.db.WithContext(ctx).Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("project_id = ? AND deleted_at IS NULL AND (path = ? OR path LIKE ? ESCAPE '\\')", projectID, dirPath, likeSubtreePrefix(dirPath)).
		Order("path ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *gormRepository) CountItemsByPath(ctx context.Context, projectID uuid.UUID, path string) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
		Where("project_id = ? AND path = ?", projectID, path).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) CreateItem(ctx context.Context, row *models.ProjectSpaceItem) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) UpdateItemFields(ctx context.Context, row *models.ProjectSpaceItem, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(row).Updates(updates).Error
}

func (r *gormRepository) UpdateItemByID(ctx context.Context, id uuid.UUID, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).Where("id = ?", id).Updates(updates).Error
}

func (r *gormRepository) DeleteSubtree(ctx context.Context, projectID uuid.UUID, dirPath string) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("project_id = ? AND deleted_at IS NULL AND (path = ? OR path LIKE ? ESCAPE '\\')", projectID, dirPath, likeSubtreePrefix(dirPath)).
		Delete(&models.ProjectSpaceItem{})
	if res.Error != nil {
		return 0, res.Error
	}
	return res.RowsAffected, nil
}

// likeSubtreePrefix builds the ESCAPE '\' LIKE pattern matching every path
// strictly under p (not p itself — callers OR in an exact-match clause for
// that). Moved here (from service.go) since every remaining caller is now a
// repository query builder.
func likeSubtreePrefix(p string) string {
	if p == "" {
		return "%"
	}
	escaped := strings.ReplaceAll(p, "\\", "\\\\")
	escaped = strings.ReplaceAll(escaped, "%", "\\%")
	escaped = strings.ReplaceAll(escaped, "_", "\\_")
	return escaped + "/%"
}

// ---------- ProjectSpaceRevision ----------

func (r *gormRepository) FindRevisionByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceRevision, error) {
	var rev models.ProjectSpaceRevision
	if err := r.db.WithContext(ctx).First(&rev, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &rev, nil
}

func (r *gormRepository) FindLiveRevisionByIDAndProject(ctx context.Context, id, projectID uuid.UUID) (*models.ProjectSpaceRevision, error) {
	var rev models.ProjectSpaceRevision
	if err := r.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND deleted_at IS NULL", id, projectID).
		First(&rev).Error; err != nil {
		return nil, err
	}
	return &rev, nil
}

func (r *gormRepository) ListRevisionsByItemID(ctx context.Context, itemID uuid.UUID) ([]models.ProjectSpaceRevision, error) {
	var revs []models.ProjectSpaceRevision
	err := r.db.WithContext(ctx).Where("item_id = ?", itemID).Order("version_no DESC").Find(&revs).Error
	return revs, err
}

func (r *gormRepository) MaxRevisionVersionNo(ctx context.Context, itemID uuid.UUID) (int, error) {
	var maxVersion int
	if err := r.db.WithContext(ctx).Model(&models.ProjectSpaceRevision{}).
		Where("item_id = ?", itemID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersion).Error; err != nil {
		return 0, err
	}
	return maxVersion, nil
}

func (r *gormRepository) CreateRevision(ctx context.Context, row *models.ProjectSpaceRevision) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) SoftDeleteRevisionsByItemIDs(ctx context.Context, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	return r.db.WithContext(ctx).
		Where("item_id IN ? AND deleted_at IS NULL", ids).
		Delete(&models.ProjectSpaceRevision{}).Error
}

// ---------- ProjectSpaceBlob (CAS) ----------

func (r *gormRepository) FindBlobByID(ctx context.Context, id uuid.UUID) (*models.ProjectSpaceBlob, error) {
	var blob models.ProjectSpaceBlob
	if err := r.db.WithContext(ctx).First(&blob, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &blob, nil
}

func (r *gormRepository) FindCommittedBlobBySHA256(ctx context.Context, sha256 string) (*models.ProjectSpaceBlob, error) {
	var blob models.ProjectSpaceBlob
	if err := r.db.WithContext(ctx).
		Where("sha256 = ? AND object_state = ?", sha256, models.SpaceBlobStateCommitted).
		First(&blob).Error; err != nil {
		return nil, err
	}
	return &blob, nil
}

func (r *gormRepository) CreateBlob(ctx context.Context, row *models.ProjectSpaceBlob) error {
	return r.db.WithContext(ctx).Create(row).Error
}

func (r *gormRepository) UpdateBlobFields(ctx context.Context, row *models.ProjectSpaceBlob, updates map[string]any) error {
	return r.db.WithContext(ctx).Model(row).Updates(updates).Error
}

func (r *gormRepository) IncrementBlobRefCount(ctx context.Context, id uuid.UUID) error {
	// clause.Locking is a no-op on UPDATE statements (it only affects SELECT
	// ... FOR UPDATE) — kept for parity with the pre-seam findOrCreateBlob
	// call site, which chained it before this exact Update.
	return r.db.WithContext(ctx).Model(&models.ProjectSpaceBlob{}).
		Where("id = ?", id).
		Clauses(clause.Locking{Strength: "UPDATE"}).
		Update("ref_count", gorm.Expr("ref_count + 1")).Error
}

// ---------- ltree ----------

func (r *gormRepository) RewriteSubtreeLtree(ctx context.Context, projectID uuid.UUID, oldLtree, newLtree string) error {
	if oldLtree == "" || newLtree == "" {
		return nil
	}
	stmt := `
		UPDATE project_space_items
		SET path_ltree = (?::text || '.' || subpath(path_ltree::ltree, nlevel(?::ltree))::text)
		WHERE project_id = ?
		  AND deleted_at IS NULL
		  AND path_ltree IS NOT NULL
		  AND path_ltree::ltree <@ ?::ltree
		  AND path_ltree <> ?
	`
	if err := r.db.WithContext(ctx).
		Exec(stmt, newLtree, oldLtree, projectID, oldLtree, oldLtree).Error; err != nil {
		return err
	}
	// Also update the moved root itself.
	return r.db.WithContext(ctx).
		Model(&models.ProjectSpaceItem{}).
		Where("project_id = ? AND path_ltree = ?", projectID, oldLtree).
		Update("path_ltree", newLtree).Error
}

// ---------- Project (authorization) ----------

func (r *gormRepository) FindProjectByID(ctx context.Context, id uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

// ---------- ArtifactRun (profile card) ----------

func (r *gormRepository) FindLatestProfileArtifactRun(ctx context.Context, projectID uuid.UUID) (*models.ArtifactRun, error) {
	var run models.ArtifactRun
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND track = ?", projectID, models.ArtifactTrackProfile).
		Order("created_at DESC").
		First(&run).Error
	if err != nil {
		return nil, err
	}
	return &run, nil
}

// ---------- Cross-project aggregation ----------

func (r *gormRepository) ListMyFiles(ctx context.Context, userID uuid.UUID, filter MyFilesFilter) ([]MyFilesRow, int64, error) {
	baseQ := r.db.WithContext(ctx).
		Model(&models.ProjectSpaceItem{}).
		Where("owner_id = ? AND item_type = ?", userID, models.SpaceItemTypeFile).
		Where("name NOT IN ?", profileCardFileNames)
	if len(filter.Kinds) > 0 {
		baseQ = baseQ.Where("file_kind IN ?", filter.Kinds)
	}
	if q := strings.TrimSpace(filter.Query); q != "" {
		baseQ = baseQ.Where("name ILIKE ?", "%"+q+"%")
	}

	var total int64
	if err := baseQ.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	dataQ := r.db.WithContext(ctx).
		Table("project_space_items psi").
		Select("psi.id, psi.project_id, p.name AS project_name, psi.path, psi.name, psi.file_kind, psi.updated_at").
		Joins("JOIN projects p ON p.id = psi.project_id AND p.deleted_at IS NULL").
		Where("psi.owner_id = ? AND psi.item_type = ? AND psi.deleted_at IS NULL", userID, models.SpaceItemTypeFile).
		Where("psi.name NOT IN ?", profileCardFileNames)
	if len(filter.Kinds) > 0 {
		dataQ = dataQ.Where("psi.file_kind IN ?", filter.Kinds)
	}
	if q := strings.TrimSpace(filter.Query); q != "" {
		dataQ = dataQ.Where("psi.name ILIKE ?", "%"+q+"%")
	}

	var rows []MyFilesRow
	err := dataQ.
		Order("psi.updated_at DESC").
		Limit(filter.PageSize).
		Offset(filter.Offset).
		Scan(&rows).Error
	if err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

// ---------- ProjectSpaceCollabDoc ----------

func (r *gormRepository) FindCollabDocByItemID(ctx context.Context, itemID uuid.UUID) (*models.ProjectSpaceCollabDoc, error) {
	var doc models.ProjectSpaceCollabDoc
	if err := r.db.WithContext(ctx).Where("item_id = ?", itemID).First(&doc).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) SaveCollabDoc(ctx context.Context, row *models.ProjectSpaceCollabDoc) error {
	return r.db.WithContext(ctx).Save(row).Error
}

func (r *gormRepository) UpdateCollabDocSnapshotRevision(ctx context.Context, itemID, revisionID uuid.UUID) error {
	return r.db.WithContext(ctx).Model(&models.ProjectSpaceCollabDoc{}).
		Where("item_id = ?", itemID).
		Update("snapshot_revision_id", revisionID).Error
}
