// Package paradigm implements the S1 CRUD, immutable version, and asset
// bi-link behavior for the unified Paradigm model.
package paradigm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrInvalidRequest    = errors.New("invalid paradigm request")
	ErrParadigmNotFound  = errors.New("paradigm not found")
	ErrAssetNotFound     = errors.New("asset not found")
	ErrLinkNotFound      = errors.New("paradigm asset link not found")
	ErrLinkAlreadyExists = errors.New("paradigm asset link already exists")
)

// Service provides the owner-scoped S1 paradigm operations.
type Service struct {
	repo Repository
	draftConfig
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// CreateParadigm creates a private user/fusion paradigm and all requested
// links in one transaction. System provenance remains pipeline-only.
func (s *Service) CreateParadigm(ctx context.Context, userID uuid.UUID, req CreateParadigmRequest) (*models.Paradigm, error) {
	if !req.TargetKind.Valid() {
		return nil, fmt.Errorf("%w: invalid target_kind %q", ErrInvalidRequest, req.TargetKind)
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		return nil, fmt.Errorf("%w: title is required", ErrInvalidRequest)
	}

	engine, err := normalizeEngine(req.TargetKind, req.Engine)
	if err != nil {
		return nil, err
	}

	origin := req.Origin
	if origin == "" {
		origin = models.ParadigmOriginUser
	}
	if origin != models.ParadigmOriginUser && origin != models.ParadigmOriginFusion {
		return nil, fmt.Errorf("%w: origin %q is server-controlled or invalid", ErrInvalidRequest, origin)
	}
	sourceMeta := "{}"
	if origin == models.ParadigmOriginFusion {
		ids, err := s.validateFusionSources(ctx, userID, req.TargetKind, req.SourceParadigmIDs)
		if err != nil {
			return nil, err
		}
		encoded, err := json.Marshal(map[string][]string{"source_paradigm_ids": ids})
		if err != nil {
			return nil, err
		}
		sourceMeta = string(encoded)
	} else if len(req.SourceParadigmIDs) > 0 {
		return nil, fmt.Errorf("%w: source_paradigm_ids is only valid for fusion origin", ErrInvalidRequest)
	}

	links, err := normalizeCreateLinks(req.AssetLinks)
	if err != nil {
		return nil, err
	}
	row := &models.Paradigm{
		ID: uuid.New(), OwnerID: userID, Visibility: models.ParadigmVisibilityPrivate,
		TargetKind: req.TargetKind, Origin: origin, Title: title, Summary: req.Summary,
		BodyMarkdown: req.BodyMarkdown, Engine: engine, Applicability: req.Applicability,
		UserEdited: false, SourceMeta: sourceMeta,
	}
	if err := s.repo.WithinTx(ctx, func(tx Repository) error {
		for _, link := range links {
			if err := assertAssetOwned(ctx, tx, userID, link.AssetKind, link.AssetID); err != nil {
				return err
			}
		}
		if err := tx.CreateParadigm(ctx, row); err != nil {
			return err
		}
		for _, link := range links {
			if err := tx.CreateLink(ctx, &models.ParadigmAssetLink{
				ID: uuid.New(), ParadigmID: row.ID, AssetKind: link.AssetKind, AssetID: link.AssetID,
				LinkOrigin: link.LinkOrigin, CreatedBy: userID,
			}); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		return nil, err
	}
	return row, nil
}

type normalizedCreateLink struct {
	AssetKind  models.ParadigmAssetKind
	AssetID    uuid.UUID
	LinkOrigin models.ParadigmLinkOrigin
}

func normalizeCreateLinks(requests []CreateParadigmAssetLinkRequest) ([]normalizedCreateLink, error) {
	seen := make(map[string]struct{}, len(requests))
	links := make([]normalizedCreateLink, 0, len(requests))
	for i, request := range requests {
		if !request.AssetKind.Valid() {
			return nil, fmt.Errorf("%w: asset_links[%d].asset_kind is invalid", ErrInvalidRequest, i)
		}
		assetID, err := uuid.Parse(strings.TrimSpace(request.ID))
		if err != nil {
			return nil, fmt.Errorf("%w: asset_links[%d].id must be a UUID", ErrInvalidRequest, i)
		}
		origin := request.LinkOrigin
		if origin == "" {
			origin = models.ParadigmLinkOriginManual
		}
		if origin != models.ParadigmLinkOriginManual && origin != models.ParadigmLinkOriginFusionInherit {
			return nil, fmt.Errorf("%w: asset_links[%d].link_origin %q is server-controlled or invalid", ErrInvalidRequest, i, origin)
		}
		key := string(request.AssetKind) + ":" + assetID.String()
		if _, duplicate := seen[key]; duplicate {
			continue
		}
		seen[key] = struct{}{}
		links = append(links, normalizedCreateLink{AssetKind: request.AssetKind, AssetID: assetID, LinkOrigin: origin})
	}
	return links, nil
}

func (s *Service) validateFusionSources(ctx context.Context, userID uuid.UUID, targetKind models.ParadigmTargetKind, rawIDs []string) ([]string, error) {
	seen := make(map[uuid.UUID]struct{}, len(rawIDs))
	ids := make([]string, 0, len(rawIDs))
	for i, rawID := range rawIDs {
		id, err := uuid.Parse(strings.TrimSpace(rawID))
		if err != nil {
			return nil, fmt.Errorf("%w: source_paradigm_ids[%d] must be a UUID", ErrInvalidRequest, i)
		}
		if _, duplicate := seen[id]; duplicate {
			continue
		}
		seen[id] = struct{}{}
		row, err := findOwnedParadigm(ctx, s.repo, userID, id, false)
		if err != nil {
			return nil, err
		}
		if row.TargetKind != targetKind {
			return nil, fmt.Errorf("%w: source_paradigm_ids[%d] target_kind does not match", ErrInvalidRequest, i)
		}
		ids = append(ids, id.String())
	}
	return ids, nil
}

// GetParadigm returns a paradigm visible to userID（owned OR public，
// 202607160953 收编对等：平台 public 章法全员可读；编辑/删除仍 owner-only）。
func (s *Service) GetParadigm(ctx context.Context, userID, paradigmID uuid.UUID) (*models.Paradigm, error) {
	return findVisibleParadigm(ctx, s.repo, userID, paradigmID)
}

// ListParadigms returns paradigms visible to userID（owned OR public），
// optionally narrowed by the two structured S1 filters.
func (s *Service) ListParadigms(ctx context.Context, userID uuid.UUID, filter ParadigmListFilter) ([]models.Paradigm, error) {
	if filter.TargetKind != "" && !filter.TargetKind.Valid() {
		return nil, fmt.Errorf("%w: invalid target_kind %q", ErrInvalidRequest, filter.TargetKind)
	}
	if filter.Origin != "" && !filter.Origin.Valid() {
		return nil, fmt.Errorf("%w: invalid origin %q", ErrInvalidRequest, filter.Origin)
	}
	return s.repo.ListVisibleParadigms(ctx, userID, filter)
}

// UpdateParadigm applies the four-field S1 patch. A system-origin paradigm is
// marked user_edited only when at least one persisted value actually changes.
func (s *Service) UpdateParadigm(ctx context.Context, userID, paradigmID uuid.UUID, req UpdateParadigmRequest) (*models.Paradigm, error) {
	if req.Title == nil && req.Summary == nil && req.BodyMarkdown == nil && req.Applicability == nil {
		return nil, fmt.Errorf("%w: at least one update field is required", ErrInvalidRequest)
	}

	row, err := findOwnedParadigm(ctx, s.repo, userID, paradigmID, false)
	if err != nil {
		return nil, err
	}

	updates := make(map[string]any, 5)
	if req.Title != nil {
		title := strings.TrimSpace(*req.Title)
		if title == "" {
			return nil, fmt.Errorf("%w: title must not be empty", ErrInvalidRequest)
		}
		if title != row.Title {
			updates["title"] = title
		}
	}
	if req.Summary != nil && *req.Summary != row.Summary {
		updates["summary"] = *req.Summary
	}
	if req.BodyMarkdown != nil && *req.BodyMarkdown != row.BodyMarkdown {
		updates["body_markdown"] = *req.BodyMarkdown
	}
	if req.Applicability != nil && *req.Applicability != row.Applicability {
		updates["applicability"] = *req.Applicability
	}

	if len(updates) == 0 {
		return row, nil
	}
	if row.Origin == models.ParadigmOriginSystem && !row.UserEdited {
		updates["user_edited"] = true
	}
	if err := s.repo.UpdateOwnedParadigmFields(ctx, userID, paradigmID, updates); err != nil {
		return nil, err
	}
	return s.GetParadigm(ctx, userID, paradigmID)
}

// DeleteParadigm removes links, frozen versions, and the identity row in one
// transaction. The parent is locked first so a concurrent freeze serializes
// behind the deletion.
func (s *Service) DeleteParadigm(ctx context.Context, userID, paradigmID uuid.UUID) error {
	return s.repo.WithinTx(ctx, func(tx Repository) error {
		if _, err := findOwnedParadigm(ctx, tx, userID, paradigmID, true); err != nil {
			return err
		}
		if err := tx.DeleteLinksByParadigm(ctx, paradigmID); err != nil {
			return err
		}
		if err := tx.DeleteVersionsByParadigm(ctx, paradigmID); err != nil {
			return err
		}
		deleted, err := tx.DeleteOwnedParadigm(ctx, userID, paradigmID)
		if err != nil {
			return err
		}
		if deleted == 0 {
			return ErrParadigmNotFound
		}
		return nil
	})
}

// FreezeVersion snapshots the current Markdown under a monotonically
// increasing version number. The owner row lock makes MAX+1 safe per paradigm.
func (s *Service) FreezeVersion(ctx context.Context, userID, paradigmID uuid.UUID, req FreezeVersionRequest) (*models.ParadigmVersion, error) {
	var version *models.ParadigmVersion
	err := s.repo.WithinTx(ctx, func(tx Repository) error {
		row, err := findOwnedParadigm(ctx, tx, userID, paradigmID, true)
		if err != nil {
			return err
		}
		maxVersion, err := tx.MaxVersionNo(ctx, paradigmID)
		if err != nil {
			return err
		}
		version = &models.ParadigmVersion{
			ID:           uuid.New(),
			ParadigmID:   paradigmID,
			VersionNo:    maxVersion + 1,
			BodyMarkdown: row.BodyMarkdown,
			Label:        strings.TrimSpace(req.Label),
			CreatedBy:    userID,
		}
		return tx.CreateVersion(ctx, version)
	})
	if err != nil {
		return nil, err
	}
	return version, nil
}

// ListVersions lists immutable snapshots newest first after proving parent
// ownership.
func (s *Service) ListVersions(ctx context.Context, userID, paradigmID uuid.UUID) ([]models.ParadigmVersion, error) {
	if _, err := findVisibleParadigm(ctx, s.repo, userID, paradigmID); err != nil {
		return nil, err
	}
	return s.repo.ListVersions(ctx, paradigmID)
}

// CreateLink validates both ends of the bi-link against the caller's owner
// scope. A missing link_origin defaults to manual. Auto links are reserved for
// the server-side extraction pipeline and cannot be forged through this public
// API service entry point.
func (s *Service) CreateLink(ctx context.Context, userID, paradigmID uuid.UUID, req CreateLinkRequest) (*models.ParadigmAssetLink, error) {
	if !req.AssetKind.Valid() {
		return nil, fmt.Errorf("%w: invalid asset_kind %q", ErrInvalidRequest, req.AssetKind)
	}
	assetID, err := uuid.Parse(req.AssetID)
	if err != nil {
		return nil, fmt.Errorf("%w: invalid asset_id", ErrInvalidRequest)
	}
	linkOrigin := req.LinkOrigin
	if linkOrigin == "" {
		linkOrigin = models.ParadigmLinkOriginManual
	}
	if linkOrigin == models.ParadigmLinkOriginAuto {
		return nil, fmt.Errorf("%w: link_origin %q is server-controlled", ErrInvalidRequest, linkOrigin)
	}
	if !linkOrigin.Valid() {
		return nil, fmt.Errorf("%w: invalid link_origin %q", ErrInvalidRequest, linkOrigin)
	}

	if _, err := findOwnedParadigm(ctx, s.repo, userID, paradigmID, false); err != nil {
		return nil, err
	}
	if err := s.assertAssetOwned(ctx, userID, req.AssetKind, assetID); err != nil {
		return nil, err
	}

	count, err := s.repo.CountLink(ctx, paradigmID, req.AssetKind, assetID)
	if err != nil {
		return nil, err
	}
	if count > 0 {
		return nil, ErrLinkAlreadyExists
	}

	row := &models.ParadigmAssetLink{
		ID:         uuid.New(),
		ParadigmID: paradigmID,
		AssetKind:  req.AssetKind,
		AssetID:    assetID,
		LinkOrigin: linkOrigin,
		CreatedBy:  userID,
	}
	if err := s.repo.CreateLink(ctx, row); err != nil {
		if isUniqueViolation(err) {
			return nil, ErrLinkAlreadyExists
		}
		return nil, err
	}
	return row, nil
}

// DeleteLink removes a link only through a parent paradigm owned by userID.
func (s *Service) DeleteLink(ctx context.Context, userID, paradigmID, linkID uuid.UUID) error {
	if _, err := findOwnedParadigm(ctx, s.repo, userID, paradigmID, false); err != nil {
		return err
	}
	deleted, err := s.repo.DeleteLink(ctx, paradigmID, linkID)
	if err != nil {
		return err
	}
	if deleted == 0 {
		return ErrLinkNotFound
	}
	return nil
}

// ListLinksByParadigm returns the reverse-link panel data after proving parent
// ownership.
func (s *Service) ListLinksByParadigm(ctx context.Context, userID, paradigmID uuid.UUID) ([]models.ParadigmAssetLink, error) {
	if _, err := findVisibleParadigm(ctx, s.repo, userID, paradigmID); err != nil {
		return nil, err
	}
	return s.repo.ListLinksByParadigm(ctx, paradigmID)
}

// ListParadigmsByAsset first proves that the requested asset belongs to the
// caller, then joins through links to paradigms owned by the same caller and
// reads the asset's latest extraction job. The ownership check deliberately
// precedes the job lookup because extraction jobs do not carry owner_id.
func (s *Service) ListParadigmsByAsset(ctx context.Context, userID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) ([]models.Paradigm, *models.ParadigmExtractionJob, error) {
	if !assetKind.Valid() {
		return nil, nil, fmt.Errorf("%w: invalid asset_kind %q", ErrInvalidRequest, assetKind)
	}
	if err := s.assertAssetOwned(ctx, userID, assetKind, assetID); err != nil {
		return nil, nil, err
	}
	rows, err := s.repo.ListParadigmsByAsset(ctx, userID, assetKind, assetID)
	if err != nil {
		return nil, nil, err
	}
	job, err := s.repo.FindLatestExtractionJobByAsset(ctx, assetKind, assetID)
	if err != nil {
		return nil, nil, err
	}
	return rows, job, nil
}

func (s *Service) assertAssetOwned(ctx context.Context, userID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error {
	return assertAssetOwned(ctx, s.repo, userID, assetKind, assetID)
}

func assertAssetOwned(ctx context.Context, repo Repository, userID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error {
	count, err := repo.CountOwnedAsset(ctx, userID, assetKind, assetID)
	if err != nil {
		return err
	}
	if count == 0 {
		return ErrAssetNotFound
	}
	return nil
}

func findVisibleParadigm(ctx context.Context, repo Repository, userID, paradigmID uuid.UUID) (*models.Paradigm, error) {
	row, err := repo.FindVisibleParadigm(ctx, userID, paradigmID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrParadigmNotFound
	}
	if err != nil {
		return nil, err
	}
	return row, nil
}

func findOwnedParadigm(ctx context.Context, repo Repository, userID, paradigmID uuid.UUID, forUpdate bool) (*models.Paradigm, error) {
	var (
		row *models.Paradigm
		err error
	)
	if forUpdate {
		row, err = repo.FindOwnedParadigmForUpdate(ctx, userID, paradigmID)
	} else {
		row, err = repo.FindOwnedParadigm(ctx, userID, paradigmID)
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrParadigmNotFound
	}
	if err != nil {
		return nil, err
	}
	return row, nil
}

func normalizeEngine(targetKind models.ParadigmTargetKind, input *string) (*string, error) {
	if targetKind != models.ParadigmTargetKindDiagram {
		if input != nil {
			return nil, fmt.Errorf("%w: engine is only valid for diagram paradigms", ErrInvalidRequest)
		}
		return nil, nil
	}
	if input == nil || strings.TrimSpace(*input) == "" {
		return nil, fmt.Errorf("%w: engine is required for diagram paradigms", ErrInvalidRequest)
	}
	engine := strings.TrimSpace(*input)
	return &engine, nil
}

func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return true
	}
	message := strings.ToLower(err.Error())
	return strings.Contains(message, "duplicate key") || strings.Contains(message, "unique constraint")
}
