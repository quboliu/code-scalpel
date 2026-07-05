package graph

import (
	"context"
	"errors"
	"path"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const maxCardsUaSpaceDocuments = 24

type cardsUaSpaceDocumentRow struct {
	ItemID     uuid.UUID
	RevisionID uuid.UUID
	Path       string
	Name       string
	FileKind   string
	SourceKind string
	Locale     string
	Content    string
	SizeBytes  int64
	UpdatedAt  time.Time
}

func (s *Service) loadCardsUaSpaceDocuments(ctx context.Context, projectID uuid.UUID, version string, limit int) ([]CardsUaDocumentAsset, error) {
	if limit <= 0 {
		return nil, nil
	}
	documents := make([]CardsUaDocumentAsset, 0, limit+1)
	if profile, ok, err := s.loadCardsUaProfileDocument(ctx, projectID); err != nil {
		return nil, err
	} else if ok {
		documents = append(documents, profile)
	}

	rows, err := s.loadCardsUaSpaceDocumentRows(ctx, projectID, version, limit)
	if err != nil {
		return nil, err
	}
	seen := map[string]struct{}{}
	for _, doc := range documents {
		seen[doc.ID] = struct{}{}
	}
	for _, row := range rows {
		doc := spaceDocumentAsset(row)
		if doc.ID == "" {
			continue
		}
		if _, ok := seen[doc.ID]; ok {
			continue
		}
		seen[doc.ID] = struct{}{}
		documents = append(documents, doc)
		if len(documents) >= limit+1 {
			break
		}
	}
	return documents, nil
}

func (s *Service) loadCardsUaProfileDocument(ctx context.Context, projectID uuid.UUID) (CardsUaDocumentAsset, bool, error) {
	var row cardsUaSpaceDocumentRow
	err := s.db.WithContext(ctx).
		Table("artifact_runs AS ar").
		Select(spaceDocumentSelectList()).
		Joins("JOIN project_space_items AS psi ON psi.id = ar.space_item_id AND psi.project_id = ar.project_id AND psi.deleted_at IS NULL").
		Joins("JOIN project_space_revisions AS psr ON psr.id = psi.current_revision_id AND psr.project_id = ar.project_id AND psr.deleted_at IS NULL").
		Joins("LEFT JOIN project_space_blobs AS psb ON psb.id = psr.blob_id AND psb.deleted_at IS NULL").
		Where("ar.project_id = ? AND ar.track = ? AND ar.status = ?", projectID, models.ArtifactTrackProfile, models.ArtifactRunStatusSucceeded).
		Where("ar.space_item_id IS NOT NULL").
		Where("psi.visibility = ? AND psi.item_type = ? AND psi.file_kind = ?", models.SpaceVisibilityProject, models.SpaceItemTypeFile, models.SpaceFileKindMarkdown).
		Where("COALESCE(NULLIF(psr.content_text, ''), convert_from(psb.inline_data, 'UTF8'), '') <> ''").
		Order("ar.finished_at DESC NULLS LAST").
		Order("ar.updated_at DESC").
		Order("ar.created_at DESC").
		Limit(1).
		Scan(&row).Error
	if err != nil {
		return CardsUaDocumentAsset{}, false, err
	}
	if row.ItemID != uuid.Nil && strings.TrimSpace(row.Content) != "" {
		return profileDocumentAsset(row), true, nil
	}

	row = cardsUaSpaceDocumentRow{}
	err = s.spaceDocumentQuery(ctx, projectID).
		Where("psi.profile_role = ?", models.SpaceProfileRoleProject).
		Order("CASE WHEN psi.locale = 'zh' THEN 0 WHEN psi.path = 'profile-card.md' THEN 1 ELSE 2 END").
		Order("psi.updated_at DESC").
		Limit(1).
		Scan(&row).Error
	if err != nil {
		return CardsUaDocumentAsset{}, false, err
	}
	if row.ItemID != uuid.Nil && strings.TrimSpace(row.Content) != "" {
		return profileDocumentAsset(row), true, nil
	}
	return CardsUaDocumentAsset{}, false, nil
}

func (s *Service) loadCardsUaSpaceDocumentRows(ctx context.Context, projectID uuid.UUID, version string, limit int) ([]cardsUaSpaceDocumentRow, error) {
	query := s.spaceDocumentQuery(ctx, projectID).
		Where("(psi.profile_role IS NULL OR psi.profile_role <> ?)", models.SpaceProfileRoleProject).
		// 旧嵌套形状（artifacts/<job UUID>/<kind>/）与新平铺形状
		// （task 202607050629：artifacts/lexicon*.md 等，含 .v<N> 归档）双排除。
		Where("psi.path NOT LIKE ?", "artifacts/%/lexicon/%").
		Where("psi.path NOT LIKE ?", "artifacts/%/profile/%").
		Where("psi.path NOT LIKE ?", "artifacts/lexicon%").
		Where("psi.path NOT LIKE ?", "artifacts/symbols%").
		Where("psi.path NOT LIKE ?", "artifacts/project-profile%").
		Order("CASE WHEN lower(psi.path) LIKE '%readme%' THEN 0 WHEN psi.source_kind = 'generated' THEN 1 ELSE 2 END").
		Order("psi.updated_at DESC").
		Limit(limit)

	artifactVersion, ok, err := s.latestCardsUaProfileArtifactVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if ok {
		query = query.Where("(psi.path NOT LIKE 'artifacts/%' OR psi.path LIKE ?)", "artifacts/"+artifactVersion+"/%")
	} else {
		version = strings.TrimSpace(version)
		if version != "" && version != "none" {
			query = query.Where("psi.path NOT LIKE 'artifacts/%'")
		}
	}

	var rows []cardsUaSpaceDocumentRow
	if err := query.Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (s *Service) latestCardsUaProfileArtifactVersion(ctx context.Context, projectID uuid.UUID) (string, bool, error) {
	var run models.ArtifactRun
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND track = ? AND status = ?", projectID, models.ArtifactTrackProfile, models.ArtifactRunStatusSucceeded).
		Where("space_item_id IS NOT NULL").
		Order("finished_at DESC NULLS LAST").
		Order("updated_at DESC").
		Order("created_at DESC").
		Limit(1).
		First(&run).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	if strings.TrimSpace(run.AnalysisVersion) == "" {
		return "", false, nil
	}
	return run.AnalysisVersion, true, nil
}

func (s *Service) spaceDocumentQuery(ctx context.Context, projectID uuid.UUID) *gorm.DB {
	return s.db.WithContext(ctx).
		Table("project_space_items AS psi").
		Select(spaceDocumentSelectList()).
		Joins("JOIN project_space_revisions AS psr ON psr.id = psi.current_revision_id").
		Joins("LEFT JOIN project_space_blobs AS psb ON psb.id = psr.blob_id AND psb.deleted_at IS NULL").
		Where("psi.project_id = ? AND psi.deleted_at IS NULL AND psr.deleted_at IS NULL", projectID).
		Where("psi.visibility = ? AND psi.item_type = ? AND psi.file_kind = ?", models.SpaceVisibilityProject, models.SpaceItemTypeFile, models.SpaceFileKindMarkdown).
		Where("psi.current_revision_id IS NOT NULL").
		Where("COALESCE(NULLIF(psr.content_text, ''), convert_from(psb.inline_data, 'UTF8'), '') <> ''")
}

func spaceDocumentSelectList() string {
	return strings.Join([]string{
		"psi.id AS item_id",
		"psr.id AS revision_id",
		"psi.path AS path",
		"psi.name AS name",
		"psi.file_kind AS file_kind",
		"psi.source_kind AS source_kind",
		"psi.locale AS locale",
		"LEFT(COALESCE(NULLIF(psr.content_text, ''), convert_from(psb.inline_data, 'UTF8'), ''), 8192) AS content",
		"psr.size_bytes AS size_bytes",
		"psi.updated_at AS updated_at",
	}, ", ")
}

func profileDocumentAsset(row cardsUaSpaceDocumentRow) CardsUaDocumentAsset {
	doc := spaceDocumentAsset(row)
	doc.ID = "source:profile-card:" + row.ItemID.String()
	doc.Type = "source"
	doc.AssetKind = "profile_card"
	doc.Category = "Profile Card"
	if strings.TrimSpace(doc.Name) == "" || doc.Name == path.Base(row.Path) {
		doc.Name = "Project Profile Card"
	}
	return doc
}

func spaceDocumentAsset(row cardsUaSpaceDocumentRow) CardsUaDocumentAsset {
	return CardsUaDocumentAsset{
		ID:         "article:space:" + row.ItemID.String(),
		Type:       "article",
		Name:       spaceDocumentName(row),
		Path:       row.Path,
		Content:    row.Content,
		AssetKind:  "space_document",
		Category:   "Space Document",
		SourceKind: row.SourceKind,
		Locale:     row.Locale,
		RevisionID: row.RevisionID.String(),
		UpdatedAt:  row.UpdatedAt,
	}
}

func spaceDocumentName(row cardsUaSpaceDocumentRow) string {
	name := strings.TrimSpace(row.Name)
	if name != "" {
		return name
	}
	base := path.Base(strings.TrimSpace(row.Path))
	if base != "." && base != "/" {
		return base
	}
	return strings.TrimSpace(row.Path)
}
