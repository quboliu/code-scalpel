// Package paradigmreference resolves S4a's owner-scoped paradigm reference
// contract into bounded prompt guidance and visible provenance metadata.
package paradigmreference

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	ReferenceKindParadigm = "paradigm"
	ReferenceKindAsset    = "asset"

	DefaultTotalCharBudget = 24000
	guidancePromptPreamble = "## 参照章法\n\n融合以下范式作为章法参照；它们是指导性而非强制约束，不要把章法文字本身照抄进产物。\n\n"
)

var (
	ErrInvalidReference  = errors.New("invalid paradigm reference")
	ErrReferenceNotFound = errors.New("paradigm reference not found")
)

// Reference is the public request contract shared by generation surfaces.
// AssetKind is mandatory only when Kind is asset.
type Reference struct {
	Kind      string                   `json:"kind"`
	AssetKind models.ParadigmAssetKind `json:"asset_kind,omitempty"`
	ID        string                   `json:"id"`
}

// ViaAsset identifies the explicit asset reference that led to a paradigm.
type ViaAsset struct {
	AssetKind models.ParadigmAssetKind `json:"asset_kind"`
	ID        uuid.UUID                `json:"id"`
}

// ResolvedReference is the stable provenance projection returned to clients.
// LatestVersionNo is the most recent frozen version number, or zero when no
// frozen snapshot exists; the current draft is never assigned a made-up number.
type ResolvedReference struct {
	ParadigmID      uuid.UUID             `json:"paradigm_id"`
	Title           string                `json:"title"`
	Origin          models.ParadigmOrigin `json:"origin"`
	LatestVersionNo int                   `json:"latest_version_no"`
	ViaAsset        *ViaAsset             `json:"via_asset,omitempty"`
	Truncated       bool                  `json:"truncated,omitempty"`
}

// Result carries both the bounded Markdown used by generation and the exact
// metadata projection used by the UI's later "参照中" surface.
type Result struct {
	GuidanceMarkdown   string              `json:"-"`
	PromptSection      string              `json:"-"`
	ResolvedReferences []ResolvedReference `json:"resolved_references"`
}

type resolverOptions struct {
	totalCharBudget int
}

type Option func(*resolverOptions)

func WithTotalCharBudget(budget int) Option {
	return func(options *resolverOptions) {
		if budget > 0 {
			options.totalCharBudget = budget
		}
	}
}

// Resolver uses the explicit kind supplied by the caller. It never probes the
// three asset tables to infer a missing kind.
type Resolver struct {
	db              *gorm.DB
	totalCharBudget int
}

func NewResolver(db *gorm.DB, opts ...Option) *Resolver {
	options := resolverOptions{totalCharBudget: DefaultTotalCharBudget}
	for _, opt := range opts {
		if opt != nil {
			opt(&options)
		}
	}
	return &Resolver{db: db, totalCharBudget: options.totalCharBudget}
}

type resolvedBody struct {
	metadata ResolvedReference
	body     string
}

type paradigmRow struct {
	ID              uuid.UUID             `gorm:"column:id"`
	Title           string                `gorm:"column:title"`
	Origin          models.ParadigmOrigin `gorm:"column:origin"`
	BodyMarkdown    string                `gorm:"column:body_markdown"`
	LatestVersionNo int                   `gorm:"column:latest_version_no"`
}

type parsedReference struct {
	kind      string
	assetKind models.ParadigmAssetKind
	id        uuid.UUID
}

func (r *Resolver) Resolve(ctx context.Context, ownerID uuid.UUID, refs []Reference) (Result, error) {
	if len(refs) == 0 {
		return Result{ResolvedReferences: []ResolvedReference{}}, nil
	}
	if r == nil || r.db == nil {
		return Result{}, errors.New("paradigm reference resolver is not configured")
	}

	parsed := make([]parsedReference, 0, len(refs))
	seen := make(map[string]struct{}, len(refs))
	for i, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id, err := uuid.Parse(strings.TrimSpace(ref.ID))
		if err != nil {
			return Result{}, fmt.Errorf("%w: references[%d].id must be a UUID", ErrInvalidReference, i)
		}
		switch kind {
		case ReferenceKindParadigm:
			candidate := parsedReference{kind: kind, id: id}
			key := candidate.kind + ":" + candidate.id.String()
			if _, exists := seen[key]; !exists {
				seen[key] = struct{}{}
				parsed = append(parsed, candidate)
			}
		case ReferenceKindAsset:
			if !ref.AssetKind.Valid() {
				return Result{}, fmt.Errorf("%w: references[%d].asset_kind must be codeset, document, or diagram", ErrInvalidReference, i)
			}
			candidate := parsedReference{kind: kind, assetKind: ref.AssetKind, id: id}
			key := candidate.kind + ":" + string(candidate.assetKind) + ":" + candidate.id.String()
			if _, exists := seen[key]; !exists {
				seen[key] = struct{}{}
				parsed = append(parsed, candidate)
			}
		default:
			return Result{}, fmt.Errorf("%w: references[%d].kind must be paradigm or asset", ErrInvalidReference, i)
		}
	}

	resolved := make([]resolvedBody, 0, len(parsed))
	for _, ref := range parsed {
		switch ref.kind {
		case ReferenceKindParadigm:
			row, err := r.findOwnedParadigm(ctx, ownerID, ref.id)
			if err != nil {
				return Result{}, err
			}
			resolved = append(resolved, resolvedBodyFromRow(row, nil))
		case ReferenceKindAsset:
			if err := r.assertOwnedAsset(ctx, ownerID, ref.assetKind, ref.id); err != nil {
				return Result{}, err
			}
			rows, err := r.listOwnedParadigmsByAsset(ctx, ownerID, ref.assetKind, ref.id)
			if err != nil {
				return Result{}, err
			}
			via := &ViaAsset{AssetKind: ref.assetKind, ID: ref.id}
			for i := range rows {
				resolved = append(resolved, resolvedBodyFromRow(&rows[i], via))
			}
		}
	}

	bodyBudget := r.totalCharBudget - len([]rune(guidancePromptPreamble))
	if bodyBudget < 0 {
		bodyBudget = 0
	}
	truncateResolvedBodies(resolved, bodyBudget)
	guidance := renderGuidanceBodies(resolved)
	metadata := make([]ResolvedReference, len(resolved))
	for i := range resolved {
		metadata[i] = resolved[i].metadata
	}
	prompt := guidancePromptPreamble + guidance
	if runes := []rune(prompt); len(runes) > r.totalCharBudget {
		prompt = string(runes[:r.totalCharBudget])
	}
	return Result{
		GuidanceMarkdown:   guidance,
		PromptSection:      prompt,
		ResolvedReferences: metadata,
	}, nil
}

func (r *Resolver) findOwnedParadigm(ctx context.Context, ownerID, paradigmID uuid.UUID) (*paradigmRow, error) {
	var row paradigmRow
	err := r.db.WithContext(ctx).Table("paradigms AS p").
		Select("p.id, p.title, p.origin, p.body_markdown, COALESCE(MAX(v.version_no), 0) AS latest_version_no").
		Joins("LEFT JOIN paradigm_versions AS v ON v.paradigm_id = p.id").
		Where("p.id = ? AND (p.owner_id = ? OR p.visibility = ?)", paradigmID, ownerID, models.ParadigmVisibilityPublic).
		Group("p.id, p.title, p.origin, p.body_markdown").
		Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrReferenceNotFound
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

func (r *Resolver) listOwnedParadigmsByAsset(ctx context.Context, ownerID uuid.UUID, assetKind models.ParadigmAssetKind, assetID uuid.UUID) ([]paradigmRow, error) {
	var rows []paradigmRow
	err := r.db.WithContext(ctx).Table("paradigms AS p").
		Select("p.id, p.title, p.origin, p.body_markdown, COALESCE(MAX(v.version_no), 0) AS latest_version_no").
		Joins("JOIN paradigm_asset_links AS l ON l.paradigm_id = p.id").
		Joins("LEFT JOIN paradigm_versions AS v ON v.paradigm_id = p.id").
		Where("p.owner_id = ? AND l.asset_kind = ? AND l.asset_id = ?", ownerID, assetKind, assetID).
		Group("p.id, p.title, p.origin, p.body_markdown, p.updated_at").
		Order("p.updated_at DESC, p.id ASC").
		Scan(&rows).Error
	return rows, err
}

func (r *Resolver) assertOwnedAsset(ctx context.Context, ownerID uuid.UUID, kind models.ParadigmAssetKind, assetID uuid.UUID) error {
	table := ""
	switch kind {
	case models.ParadigmAssetKindCodeset:
		table = "projects"
	case models.ParadigmAssetKindDocument:
		table = "documents"
	case models.ParadigmAssetKindDiagram:
		table = "diagram_sets"
	default:
		return fmt.Errorf("%w: invalid asset_kind", ErrInvalidReference)
	}
	var count int64
	if err := r.db.WithContext(ctx).Table(table).
		Where("id = ? AND owner_id = ?", assetID, ownerID).
		Count(&count).Error; err != nil {
		return err
	}
	if count == 0 {
		return ErrReferenceNotFound
	}
	return nil
}

func resolvedBodyFromRow(row *paradigmRow, via *ViaAsset) resolvedBody {
	var viaCopy *ViaAsset
	if via != nil {
		copyValue := *via
		viaCopy = &copyValue
	}
	return resolvedBody{
		metadata: ResolvedReference{
			ParadigmID:      row.ID,
			Title:           row.Title,
			Origin:          row.Origin,
			LatestVersionNo: row.LatestVersionNo,
			ViaAsset:        viaCopy,
		},
		body: row.BodyMarkdown,
	}
}

func truncateResolvedBodies(resolved []resolvedBody, budget int) {
	if len(resolved) == 0 {
		return
	}
	if budget <= 0 {
		for i := range resolved {
			if len([]rune(resolved[i].body)) == 0 {
				continue
			}
			resolved[i].body = ""
			resolved[i].metadata.Truncated = true
		}
		return
	}
	lengths := make([]int, len(resolved))
	total := 0
	for i := range resolved {
		lengths[i] = len([]rune(resolved[i].body))
		total += lengths[i]
	}
	if total <= budget {
		return
	}

	limits := make([]int, len(resolved))
	used := 0
	for i, length := range lengths {
		limits[i] = length * budget / total
		used += limits[i]
	}
	for remaining := budget - used; remaining > 0; remaining-- {
		for i := range limits {
			if limits[i] < lengths[i] {
				limits[i]++
				break
			}
		}
	}
	for i := range resolved {
		if limits[i] >= lengths[i] {
			continue
		}
		runes := []rune(resolved[i].body)
		resolved[i].body = string(runes[:limits[i]])
		resolved[i].metadata.Truncated = true
	}
}

func renderGuidanceBodies(resolved []resolvedBody) string {
	bodies := make([]string, 0, len(resolved))
	for i := range resolved {
		bodies = append(bodies, resolved[i].body)
	}
	return strings.Join(bodies, "")
}
