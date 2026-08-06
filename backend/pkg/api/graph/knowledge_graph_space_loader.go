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
	for i := range documents {
		doc := documents[i]
		seen[doc.ID] = struct{}{}
	}
	for i := range rows {
		row := rows[i]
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
	row, err := s.repo.FindProfileArtifactDocumentRow(ctx, projectID)
	if err != nil {
		return CardsUaDocumentAsset{}, false, err
	}
	if row.ItemID != uuid.Nil && strings.TrimSpace(row.Content) != "" {
		return profileDocumentAsset(row), true, nil
	}

	row, err = s.repo.FindProfileCardSpaceDocumentRow(ctx, projectID)
	if err != nil {
		return CardsUaDocumentAsset{}, false, err
	}
	if row.ItemID != uuid.Nil && strings.TrimSpace(row.Content) != "" {
		return profileDocumentAsset(row), true, nil
	}
	return CardsUaDocumentAsset{}, false, nil
}

func (s *Service) loadCardsUaSpaceDocumentRows(ctx context.Context, projectID uuid.UUID, version string, limit int) ([]cardsUaSpaceDocumentRow, error) {
	artifactVersion, ok, err := s.latestCardsUaProfileArtifactVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	excludeArtifactsPrefix := false
	if !ok {
		version = strings.TrimSpace(version)
		if version != "" && version != "none" {
			excludeArtifactsPrefix = true
		}
	}

	rows, err := s.repo.FindSpaceDocumentRows(ctx, projectID, limit, artifactVersion, excludeArtifactsPrefix)
	if err != nil {
		return nil, err
	}
	return rows, nil
}

func (s *Service) latestCardsUaProfileArtifactVersion(ctx context.Context, projectID uuid.UUID) (string, bool, error) {
	run, err := s.repo.FindLatestSucceededArtifactRunWithSpaceItem(ctx, projectID, models.ArtifactTrackProfile)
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
