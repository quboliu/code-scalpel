package paradigm

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// DraftAssetSource is the bounded, owner-verified source projection used by
// the S5a hand-draft prompt. Codesets intentionally expose a profile summary
// rather than their repository contents.
type DraftAssetSource struct {
	AssetKind models.ParadigmAssetKind
	ID        uuid.UUID
	Title     string
	Body      string
	Engine    string
}

// Repository is the persistence seam for the S1 paradigm identity, version,
// and bi-link operations. Every owner-sensitive read includes ownerID in the
// query rather than relying on a caller-side authorization check alone.
type Repository interface {
	WithinTx(ctx context.Context, fn func(tx Repository) error) error

	CreateParadigm(ctx context.Context, row *models.Paradigm) error
	FindOwnedParadigm(ctx context.Context, ownerID, paradigmID uuid.UUID) (*models.Paradigm, error)

	// FindVisibleParadigm 读路径可见性（owned OR public），写路径勿用。
	FindVisibleParadigm(ctx context.Context, userID, paradigmID uuid.UUID) (*models.Paradigm, error)
	FindOwnedParadigmForUpdate(ctx context.Context, ownerID, paradigmID uuid.UUID) (*models.Paradigm, error)
	FindPipelineSystemParadigmForUpdate(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (*models.Paradigm, error)
	ListVisibleParadigms(ctx context.Context, userID uuid.UUID, filter ParadigmListFilter) ([]models.Paradigm, error)
	UpdateOwnedParadigmFields(ctx context.Context, ownerID, paradigmID uuid.UUID, updates map[string]any) error
	DeleteOwnedParadigm(ctx context.Context, ownerID, paradigmID uuid.UUID) (int64, error)

	MaxVersionNo(ctx context.Context, paradigmID uuid.UUID) (int, error)
	CreateVersion(ctx context.Context, row *models.ParadigmVersion) error
	ListVersions(ctx context.Context, paradigmID uuid.UUID) ([]models.ParadigmVersion, error)
	DeleteVersionsByParadigm(ctx context.Context, paradigmID uuid.UUID) error

	CountLink(ctx context.Context, paradigmID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (int64, error)
	CreateLink(ctx context.Context, row *models.ParadigmAssetLink) error
	DeleteLink(ctx context.Context, paradigmID, linkID uuid.UUID) (int64, error)
	ListLinksByParadigm(ctx context.Context, paradigmID uuid.UUID) ([]models.ParadigmAssetLink, error)
	DeleteLinksByParadigm(ctx context.Context, paradigmID uuid.UUID) error
	ListParadigmsByAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) ([]models.Paradigm, error)
	FindLatestExtractionJobByAsset(ctx context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (*models.ParadigmExtractionJob, error)

	CountOwnedAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (int64, error)
	LoadOwnedDraftAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) (DraftAssetSource, error)
}
