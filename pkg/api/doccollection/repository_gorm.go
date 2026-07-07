package doccollection

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository builds a Repository backed by db.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// --- Collections ---

func (r *gormRepository) ListCollectionsOwnedBy(ctx context.Context, userID uuid.UUID) ([]models.DocumentCollection, error) {
	var collections []models.DocumentCollection
	if err := r.db.WithContext(ctx).Scopes(assets.Scope("").Own(userID).Gorm()).
		Order("sort_order ASC, created_at ASC").
		Find(&collections).Error; err != nil {
		return nil, err
	}
	return collections, nil
}

func (r *gormRepository) FindCollectionBySlug(ctx context.Context, userID uuid.UUID, slug string) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	if err := r.db.WithContext(ctx).Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("slug = ?", slug).
		First(&existing).Error; err != nil {
		return nil, err
	}
	return &existing, nil
}

func (r *gormRepository) CreateCollection(ctx context.Context, collection *models.DocumentCollection) error {
	return r.db.WithContext(ctx).Create(collection).Error
}

func (r *gormRepository) FindOwnedCollection(ctx context.Context, collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	var collection models.DocumentCollection
	if err := r.db.WithContext(ctx).Where("id = ?", collectionID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&collection).Error; err != nil {
		return nil, err
	}
	return &collection, nil
}

func (r *gormRepository) FindCollectionByID(ctx context.Context, collectionID uuid.UUID) (*models.DocumentCollection, error) {
	var collection models.DocumentCollection
	if err := r.db.WithContext(ctx).First(&collection, "id = ?", collectionID).Error; err != nil {
		return nil, err
	}
	return &collection, nil
}

func (r *gormRepository) UpdateCollectionFields(ctx context.Context, collectionID uuid.UUID, updates map[string]interface{}) error {
	return r.db.WithContext(ctx).Model(&models.DocumentCollection{}).
		Where("id = ?", collectionID).
		Updates(updates).Error
}

func (r *gormRepository) CountCollectionsBySlug(ctx context.Context, userID uuid.UUID, slug string) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.DocumentCollection{}).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("slug = ?", slug).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) DeleteCollectionCascade(ctx context.Context, collectionID uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("collection_id = ?", collectionID).Delete(&models.Document{}).Error; err != nil {
			return err
		}
		return tx.Delete(&models.DocumentCollection{}, "id = ?", collectionID).Error
	})
}

// --- Documents: read ---

func (r *gormRepository) ListDocumentsByCollection(ctx context.Context, collectionID uuid.UUID, tag string) ([]models.Document, error) {
	query := r.db.WithContext(ctx).Where("collection_id = ?", collectionID)
	if tag != "" {
		tagJSON, _ := json.Marshal([]string{tag})
		query = query.Where("tags::jsonb @> ?::jsonb", string(tagJSON))
	}

	var docs []models.Document
	// Task 202605240500：置顶 doc（is_pinned=true）排在所有非置顶之前。
	if err := query.Order("is_pinned DESC, sort_order ASC, created_at ASC").Find(&docs).Error; err != nil {
		return nil, err
	}
	return docs, nil
}

func (r *gormRepository) ListPublicDocuments(ctx context.Context, filter PublicDocumentListFilter) ([]models.Document, int64, error) {
	query := r.db.WithContext(ctx).Model(&models.Document{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{
			PublishedPointer: "published_revision_id",
			PublicValue:      models.DocumentVisibilityPublic,
		}).Public().PublishedOnly().Gorm())
	if q := strings.TrimSpace(filter.Query); q != "" {
		query = query.Where("LOWER(title) LIKE ?", "%"+strings.ToLower(q)+"%")
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var docs []models.Document
	if err := query.
		Order("updated_at DESC, created_at DESC").
		Limit(filter.PageSize).
		Offset((filter.Page - 1) * filter.PageSize).
		Find(&docs).Error; err != nil {
		return nil, 0, err
	}
	return docs, total, nil
}

func (r *gormRepository) ListOwnedDocumentsForStudio(ctx context.Context, userID uuid.UUID, filter StudioDocumentListFilter) ([]models.Document, error) {
	query := r.db.WithContext(ctx).Table("documents").
		Select("documents.*").
		Scopes(assets.Scope("documents").Own(userID).Gorm()).
		Where("documents.is_archived = ?", false)

	if len(filter.IDs) > 0 {
		query = query.Where("documents.id IN ?", filter.IDs)
	}

	if q := strings.TrimSpace(filter.Query); q != "" {
		query = query.Where("LOWER(documents.title) LIKE ?", "%"+strings.ToLower(q)+"%")
	}

	switch filter.Status {
	case "draft":
		query = query.Where("documents.published_revision_id IS NULL")
	case "published":
		query = query.Where("documents.published_revision_id IS NOT NULL")
	}

	var docs []models.Document
	if err := query.Order("documents.updated_at DESC").Find(&docs).Error; err != nil {
		return nil, err
	}
	return docs, nil
}

func (r *gormRepository) FindOwnedDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindReadableDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := r.db.WithContext(ctx).Table("documents").
		Select("documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.id = ? AND (documents.owner_id = ? OR dco.user_id IS NOT NULL)", documentID, userID).
		First(&doc).Error
	if err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindPublishedDocumentPublic(ctx context.Context, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).Where("id = ?", documentID).
		Scopes(assets.ScopeFor(assets.ScopeColumns{
			PublishedPointer: "published_revision_id",
			PublicValue:      models.DocumentVisibilityPublic,
		}).Public().PublishedOnly().Gorm()).
		First(&doc).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindDocumentByID(ctx context.Context, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).First(&doc, "id = ?", documentID).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindDocumentByIDInCollection(ctx context.Context, documentID, collectionID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).First(&doc, "id = ? AND collection_id = ?", documentID, collectionID).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

func (r *gormRepository) FindActiveDocumentBySpaceSource(ctx context.Context, userID, spaceItemID uuid.UUID) (*models.Document, error) {
	var existing models.Document
	if err := r.db.WithContext(ctx).Where("source_space_item_id = ? AND is_archived = ?", spaceItemID, false).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		Order("created_at ASC").
		First(&existing).Error; err != nil {
		return nil, err
	}
	return &existing, nil
}

func (r *gormRepository) FindDocumentAttachments(ctx context.Context, documentID uuid.UUID) (string, error) {
	var doc models.Document
	if err := r.db.WithContext(ctx).Select("attachments").First(&doc, "id = ?", documentID).Error; err != nil {
		return "", err
	}
	return doc.Attachments, nil
}

// --- Documents: write ---

func (r *gormRepository) CreateDocument(ctx context.Context, doc *models.Document) error {
	return r.db.WithContext(ctx).Create(doc).Error
}

func (r *gormRepository) UpdateDocumentFields(ctx context.Context, documentID uuid.UUID, updates map[string]interface{}) error {
	return r.db.WithContext(ctx).Model(&models.Document{}).
		Where("id = ?", documentID).
		Updates(updates).Error
}

func (r *gormRepository) PatchDocumentAttachments(ctx context.Context, documentID uuid.UUID, patchJSON string) error {
	// 原子 key-level 合并：用 Postgres jsonb `||` 只覆写本 key，避免与并发写 attachments
	// 的路径 read-modify-write 互相覆盖（见 ADR 0010 并发约束）。
	return r.db.WithContext(ctx).Model(&models.Document{}).
		Where("id = ?", documentID).
		Update("attachments", gorm.Expr("COALESCE(attachments, '{}'::jsonb) || ?::jsonb", patchJSON)).Error
}

func (r *gormRepository) DeleteDocumentByID(ctx context.Context, documentID uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&models.Document{}, "id = ?", documentID).Error
}

// --- Publish / fork ---

func (r *gormRepository) PublishDocument(ctx context.Context, userID, documentID uuid.UUID, expectedRevisionID *uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		locked, err := findOwnedDocumentForUpdate(tx, documentID, userID)
		if err != nil {
			return err
		}
		if expectedRevisionID != nil {
			if locked.CurrentRevisionID == nil || *locked.CurrentRevisionID != *expectedRevisionID {
				return ErrVersionConflict
			}
		}

		publishedRevisionID, err := ensureCurrentDocumentRevision(tx, locked, userID)
		if err != nil {
			return err
		}

		res := tx.Model(&models.Document{}).
			Where("id = ?", locked.ID).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"current_revision_id":   publishedRevisionID,
				"published_revision_id": publishedRevisionID,
				"visibility":            models.DocumentVisibilityPublic,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrDocumentNotFound
		}
		return nil
	})
}

func (r *gormRepository) UnpublishDocument(ctx context.Context, userID, documentID uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		locked, err := findOwnedDocumentForUpdate(tx, documentID, userID)
		if err != nil {
			return err
		}
		res := tx.Model(&models.Document{}).
			Where("id = ?", locked.ID).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"published_revision_id": nil,
				"visibility":            models.DocumentVisibilityPrivate,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrDocumentNotFound
		}
		return nil
	})
}

// findOwnedDocumentForUpdate loads documentID scoped to userID with a
// row-level `FOR UPDATE` lock, for use inside a Publish/Unpublish
// transaction.
func findOwnedDocumentForUpdate(tx *gorm.DB, documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

// ensureCurrentDocumentRevision returns row's current revision id, creating a
// fresh revision snapshot first when the existing one (if any) does not
// match the live markdown/content.
func ensureCurrentDocumentRevision(tx *gorm.DB, row *models.Document, userID uuid.UUID) (uuid.UUID, error) {
	liveContent := normalizeContent([]byte(row.Content))
	if row.CurrentRevisionID != nil {
		var current models.DocumentRevision
		err := tx.First(&current, "id = ? AND document_id = ?", *row.CurrentRevisionID, row.ID).Error
		if err == nil &&
			current.MarkdownSnapshot == row.Markdown &&
			normalizeContent([]byte(current.ContentSnapshot)) == liveContent {
			return current.ID, nil
		}
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return uuid.Nil, err
		}
	}

	revision := models.DocumentRevision{
		ID:               uuid.New(),
		DocumentID:       row.ID,
		ParentRevisionID: row.CurrentRevisionID,
		MarkdownSnapshot: row.Markdown,
		ContentSnapshot:  liveContent,
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeManual,
		ApplyMode:        models.DocumentApplyModeConfirm,
		Summary:          "Publish snapshot",
		CreatedBy:        userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return uuid.Nil, err
	}
	row.CurrentRevisionID = &revision.ID
	return revision.ID, nil
}

func (r *gormRepository) ExistingActiveDocumentFork(ctx context.Context, userID, srcID uuid.UUID) (*uuid.UUID, error) {
	return assets.ExistingActiveForkID(r.db.WithContext(ctx), assets.ForkGuardOptions{
		Table:          "documents",
		ArchivedColumn: "is_archived",
	}, userID, srcID)
}

func (r *gormRepository) FindRevisionByID(ctx context.Context, revisionID uuid.UUID) (*models.DocumentRevision, error) {
	var rev models.DocumentRevision
	if err := r.db.WithContext(ctx).First(&rev, "id = ?", revisionID).Error; err != nil {
		return nil, err
	}
	return &rev, nil
}

func (r *gormRepository) FindRevisionsByIDs(ctx context.Context, revisionIDs []uuid.UUID) ([]models.DocumentRevision, error) {
	var revisions []models.DocumentRevision
	if err := r.db.WithContext(ctx).Where("id IN ?", revisionIDs).Find(&revisions).Error; err != nil {
		return nil, err
	}
	return revisions, nil
}

// --- Tags ---

func (r *gormRepository) ListTagCounts(ctx context.Context, collectionID uuid.UUID) ([]TagCountRow, error) {
	var rows []TagCountRow
	sql := `SELECT t.tag AS tag, COUNT(*) AS count,
		COALESCE(m.namespace, 'user') AS namespace,
		COALESCE(m.color, '') AS color
		FROM (
			SELECT id, jsonb_array_elements_text(tags) AS tag
			FROM documents
			WHERE collection_id = ? AND is_archived = false
		) t
		LEFT JOIN tag_metadata m ON m.name = t.tag
		GROUP BY t.tag, m.namespace, m.color
		ORDER BY count DESC, tag ASC`
	if err := r.db.WithContext(ctx).Raw(sql, collectionID).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// UpsertTagAndMaybeRename 修改 tag 元信息（color / description / namespace），可选 rename。
//
// 若 finalName != currentName，按以下顺序执行（DB transaction）：
//  1. 在 tag_metadata 插一行 finalName（拷 color/namespace 等），或更新已有行
//  2. 把 collection 下所有 documents.tags 数组里的旧 name 替换为 finalName（jsonb 数组操作）
//  3. 删原 name 的 tag_metadata 行（若有）
//
// 注意：rename 只影响该 collection 的 documents；tag_metadata 是全局共享的，
// 若多 collection 共用该 name，rename 会跨 collection 改名——这是 known
// trade-off（一个 user 通常只有一个 default collection；多 collection 跨用同名
// tag 场景极少）。
func (r *gormRepository) UpsertTagAndMaybeRename(ctx context.Context, collectionID, userID uuid.UUID, currentName, finalName string, req UpdateTagRequest) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// 1. upsert tag_metadata(finalName, ...) — 默认从老 row 继承
		var meta models.TagMetadata
		oldErr := tx.Where("name = ?", currentName).First(&meta).Error
		hadOld := oldErr == nil

		final := models.TagMetadata{
			Name:      finalName,
			Namespace: models.TagNamespaceUser,
			CreatedBy: userID,
		}
		if hadOld {
			final.Namespace = meta.Namespace
			final.Color = meta.Color
			final.Description = meta.Description
			final.CreatedBy = meta.CreatedBy
			final.CreatedAt = meta.CreatedAt
		}
		if req.Color != nil {
			final.Color = *req.Color
		}
		if req.Description != nil {
			final.Description = *req.Description
		}
		if req.Namespace != nil {
			final.Namespace = *req.Namespace
		}

		// upsert via FullSaveAssociations: try update then insert
		if err := tx.Where("name = ?", finalName).Assign(map[string]interface{}{
			"namespace":   final.Namespace,
			"color":       final.Color,
			"description": final.Description,
		}).FirstOrCreate(&final).Error; err != nil {
			return err
		}

		// 2. 若 rename，批量替换所有 documents.tags 数组里的字面（jsonb_path_query/array 操作）
		//    PostgreSQL 没有原生 jsonb_array_replace，用「移除 + 追加 + 去重」组合：
		//    CASE WHEN v = old THEN new ELSE v END
		if hadOld && finalName != currentName {
			tagJSON, _ := json.Marshal([]string{currentName})
			updateSQL := `UPDATE documents SET tags = (
				SELECT COALESCE(jsonb_agg(DISTINCT
					CASE WHEN v = ? THEN ?::text ELSE v END
				), '[]'::jsonb)
				FROM jsonb_array_elements_text(documents.tags) AS v
			)
			WHERE collection_id = ?
			AND tags::jsonb @> ?::jsonb`
			if err := tx.Exec(updateSQL, currentName, finalName, collectionID, string(tagJSON)).Error; err != nil {
				return err
			}
			// 3. 删旧 name 的 tag_metadata
			if err := tx.Where("name = ?", currentName).Delete(&models.TagMetadata{}).Error; err != nil {
				return err
			}
		}

		return nil
	})
}

// RemoveTagEverywhere 从 collection 下所有 documents.tags 数组中移除该 name，并删
// tag_metadata 行。用 DB transaction 保证原子。
func (r *gormRepository) RemoveTagEverywhere(ctx context.Context, collectionID uuid.UUID, name string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		tagJSON, _ := json.Marshal([]string{name})
		updateSQL := `UPDATE documents SET tags = (
			SELECT COALESCE(jsonb_agg(v), '[]'::jsonb)
			FROM jsonb_array_elements_text(documents.tags) AS v
			WHERE v <> ?
		)
		WHERE collection_id = ?
		AND tags::jsonb @> ?::jsonb`
		if err := tx.Exec(updateSQL, name, collectionID, string(tagJSON)).Error; err != nil {
			return err
		}
		return tx.Where("name = ?", name).Delete(&models.TagMetadata{}).Error
	})
}

// MergeTagEverywhere 把 from 的所有出现替换为 to（自动去重），删 from 的 metadata。
// 等价于「rename from → to」，但保留 to 已有的 metadata（color/namespace）。
func (r *gormRepository) MergeTagEverywhere(ctx context.Context, collectionID uuid.UUID, from, to string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		fromJSON, _ := json.Marshal([]string{from})
		updateSQL := `UPDATE documents SET tags = (
			SELECT COALESCE(jsonb_agg(DISTINCT
				CASE WHEN v = ? THEN ?::text ELSE v END
			), '[]'::jsonb)
			FROM jsonb_array_elements_text(documents.tags) AS v
		)
		WHERE collection_id = ?
		AND tags::jsonb @> ?::jsonb`
		if err := tx.Exec(updateSQL, from, to, collectionID, string(fromJSON)).Error; err != nil {
			return err
		}
		// 删 from 的 metadata；to 的 metadata 保留
		return tx.Where("name = ?", from).Delete(&models.TagMetadata{}).Error
	})
}

func (r *gormRepository) MergeAutoTags(ctx context.Context, documentID uuid.UUID, merged []string, added []string, userID uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		mergedJSON, _ := json.Marshal(merged)
		if err := tx.Model(&models.Document{}).Where("id = ?", documentID).Update("tags", string(mergedJSON)).Error; err != nil {
			return err
		}
		for _, name := range added {
			meta := models.TagMetadata{
				Name:      name,
				Namespace: models.TagNamespaceAuto,
				CreatedBy: userID,
			}
			// FirstOrCreate：已存在不覆盖（用户可能已手动改色）
			if err := tx.Where("name = ?", name).Attrs(meta).FirstOrCreate(&meta).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// --- Skills ---

func (r *gormRepository) FindSkillBySlug(ctx context.Context, slug, targetType string) (*models.Skill, error) {
	var skill models.Skill
	if err := r.db.WithContext(ctx).Where("slug = ? AND target_type = ?", slug, targetType).First(&skill).Error; err != nil {
		return nil, err
	}
	return &skill, nil
}

func (r *gormRepository) ListSkillsByTargetTypeAndStatus(ctx context.Context, targetType, status string) ([]models.Skill, error) {
	var skills []models.Skill
	if err := r.db.WithContext(ctx).Where("target_type = ? AND status = ?", targetType, status).
		Order("slug").Find(&skills).Error; err != nil {
		return nil, err
	}
	return skills, nil
}

// --- Templates ---

func (r *gormRepository) FindActiveTemplateVersion(ctx context.Context, versionID uuid.UUID) (*models.DocumentTemplateVersion, error) {
	var version models.DocumentTemplateVersion
	if err := r.db.WithContext(ctx).First(&version, "id = ? AND status = ?", versionID, models.DocumentTemplateStatusActive).Error; err != nil {
		return nil, err
	}
	return &version, nil
}

func (r *gormRepository) FindVisibleTemplate(ctx context.Context, templateID, userID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := r.db.WithContext(ctx).Where("id = ? AND status <> ?", templateID, models.DocumentTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&template).Error
	if err != nil {
		return nil, err
	}
	return &template, nil
}

func (r *gormRepository) FindTemplateVersionByTemplate(ctx context.Context, templateID, versionID uuid.UUID) (*models.DocumentTemplateVersion, error) {
	var version models.DocumentTemplateVersion
	err := r.db.WithContext(ctx).First(&version, "id = ? AND template_id = ? AND status = ?", versionID, templateID, models.DocumentTemplateStatusActive).Error
	if err != nil {
		return nil, err
	}
	return &version, nil
}
