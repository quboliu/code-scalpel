package paradigm

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ErrSystemPipelineUserEdited preserves a user's edit from automatic refresh.
// Pipeline callers translate it to their job-level skipped terminal state.
var ErrSystemPipelineUserEdited = errors.New("system pipeline paradigm was edited by user")

// SystemPipelineInput is deliberately not an HTTP DTO. It is the narrow
// persistence seam reserved for trusted asynchronous extraction pipelines.
// Public CreateParadigm continues to reject system provenance and auto links.
type SystemPipelineInput struct {
	OwnerID       uuid.UUID
	AssetKind     models.ParadigmAssetKind
	AssetID       uuid.UUID
	TargetKind    models.ParadigmTargetKind
	Title         string
	Summary       string
	BodyMarkdown  string
	Applicability string
	SourceMeta    string
}

// PersistSystemPipelineParadigm creates or refreshes the sole pipeline-owned
// system paradigm for an asset. It has no handler and must only be called by
// in-process pipelines after their source asset was loaded authoritatively.
func (s *Service) PersistSystemPipelineParadigm(ctx context.Context, input SystemPipelineInput) (*models.Paradigm, error) {
	if s == nil || s.repo == nil {
		return nil, errors.New("paradigm system pipeline service is not configured")
	}
	if input.OwnerID == uuid.Nil || input.AssetID == uuid.Nil || !input.AssetKind.Valid() || !input.TargetKind.Valid() {
		return nil, fmt.Errorf("%w: invalid system pipeline identity", ErrInvalidRequest)
	}
	if input.TargetKind != models.ParadigmTargetKindCodeset || input.AssetKind != models.ParadigmAssetKindCodeset {
		return nil, fmt.Errorf("%w: system pipeline target and asset kind must be codeset", ErrInvalidRequest)
	}
	input.Title = strings.TrimSpace(input.Title)
	input.Summary = strings.TrimSpace(input.Summary)
	input.BodyMarkdown = strings.TrimSpace(input.BodyMarkdown)
	input.Applicability = strings.TrimSpace(input.Applicability)
	input.SourceMeta = strings.TrimSpace(input.SourceMeta)
	if input.Title == "" || input.Summary == "" || input.BodyMarkdown == "" || input.Applicability == "" {
		return nil, fmt.Errorf("%w: system pipeline content is incomplete", ErrInvalidRequest)
	}
	if input.SourceMeta == "" {
		input.SourceMeta = "{}"
	}

	var result *models.Paradigm
	err := s.repo.WithinTx(ctx, func(tx Repository) error {
		if err := assertAssetOwned(ctx, tx, input.OwnerID, input.AssetKind, input.AssetID); err != nil {
			return err
		}
		existing, err := tx.FindPipelineSystemParadigmForUpdate(ctx, input.OwnerID, input.AssetKind, input.AssetID)
		switch {
		case errors.Is(err, gorm.ErrRecordNotFound):
			row := &models.Paradigm{
				ID: uuid.New(), OwnerID: input.OwnerID, Visibility: models.ParadigmVisibilityPrivate,
				TargetKind: input.TargetKind, Origin: models.ParadigmOriginSystem,
				Title: input.Title, Summary: input.Summary, BodyMarkdown: input.BodyMarkdown,
				Applicability: input.Applicability, SourceMeta: input.SourceMeta,
			}
			if err := tx.CreateParadigm(ctx, row); err != nil {
				return err
			}
			if err := tx.CreateLink(ctx, &models.ParadigmAssetLink{
				ID: uuid.New(), ParadigmID: row.ID, AssetKind: input.AssetKind, AssetID: input.AssetID,
				LinkOrigin: models.ParadigmLinkOriginAuto, CreatedBy: input.OwnerID,
			}); err != nil {
				return err
			}
			result = row
			return nil
		case err != nil:
			return err
		case existing.UserEdited:
			return ErrSystemPipelineUserEdited
		}

		if existing.TargetKind != input.TargetKind {
			return errors.New("pipeline system paradigm identity does not match asset")
		}
		if existing.SourceMeta == input.SourceMeta {
			result = existing
			return nil
		}
		maxVersion, err := tx.MaxVersionNo(ctx, existing.ID)
		if err != nil {
			return err
		}
		if err := tx.CreateVersion(ctx, &models.ParadigmVersion{
			ID: uuid.New(), ParadigmID: existing.ID, VersionNo: maxVersion + 1,
			BodyMarkdown: existing.BodyMarkdown, Label: "自动抽取前快照", CreatedBy: input.OwnerID,
		}); err != nil {
			return err
		}
		if err := tx.UpdateOwnedParadigmFields(ctx, input.OwnerID, existing.ID, map[string]any{
			"title": input.Title, "summary": input.Summary, "body_markdown": input.BodyMarkdown,
			"applicability": input.Applicability, "source_meta": input.SourceMeta,
		}); err != nil {
			return err
		}
		existing.Title, existing.Summary, existing.BodyMarkdown = input.Title, input.Summary, input.BodyMarkdown
		existing.Applicability, existing.SourceMeta = input.Applicability, input.SourceMeta
		result = existing
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}
